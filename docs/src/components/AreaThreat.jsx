import { useEffect, useRef, useState } from 'react';
import { useSim } from '../state/simulationStore.js';
import { useLayout } from '../state/layoutStore.js';
import { loadRealData } from '../data/realData.js';

export default function AreaThreat({ tabs }) {
  const mode = useSim((s) => s.mode), view = useSim((s) => s.view), ids = useSim((s) => s.catalogIds);
  const [q, setQ] = useState(''), [places, setPlaces] = useState([]), [place, setPlace] = useState(null);
  const [list, setList] = useState(null), [note, setNote] = useState(''), [open, setOpen] = useState(true);
  const worker = useRef(null);
  useEffect(() => () => worker.current?.terminate(), []);
  if (mode !== 'orbit' || view !== 'earth') return null;

  async function lookUp(e) {
    e.preventDefault();
    if (q.trim().length < 2) return;
    worker.current?.terminate();
    setOpen(true); setPlace(null); setList(null); setNote('Searching...');
    try {
      const [name, ...rest] = q.split(',').map((t) => t.trim());   // "Houston, Texas" -> search Houston, prefer Texas
      const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=20&language=en&name=${encodeURIComponent(name)}`);
      if (!res.ok) throw new Error(res.status);
      let found = (await res.json()).results || [];
      const hint = rest.join(' ').toLowerCase();
      const match = found.filter((p) => `${p.admin1 || ''} ${p.country || ''}`.toLowerCase().includes(hint));
      if (hint && match.length) found = match;
      setPlaces(found.slice(0, 5));
      setNote(found.length ? 'Choose your place:' : 'No place found. Try a nearby city.');
    } catch { setNote('Place search is unavailable. Check your internet connection.'); }
  }

  async function choose(p) {
    setPlace(p); setPlaces([]); setNote('Checking every tracked object for the next 24 hours...');
    const { debris = [] } = await loadRealData();
    const tracked = new Set(ids || []);
    worker.current?.terminate();
    const w = new Worker(new URL('../utils/area.worker.js', import.meta.url), { type: 'module' });
    worker.current = w;
    w.onmessage = ({ data }) => { setList(data); setNote(''); w.terminate(); };
    w.onerror = () => { setNote('The search failed. Please try again.'); w.terminate(); };
    w.postMessage({ debris: debris.filter((d) => tracked.has(d.id)), lat: p.latitude, lon: p.longitude });
  }

  function track(d) {
    const i = ids.indexOf(d.id), st = useSim.getState();
    st.setSelected(i); st.setTrack(i);
    useLayout.getState().patch('inspector', { hidden: false });
    setOpen(false);
  }

  const where = (p) => [p.name, p.admin1, p.country].filter(Boolean).join(', ');
  return (
    <div className="find">
      {tabs}
      <form className="find-in" onSubmit={lookUp}>
        <input value={q} placeholder="Your city, e.g. Houston, Texas" onChange={(e) => setQ(e.target.value)} onFocus={() => setOpen(true)} />
        <button type="submit">Search</button>
      </form>
      {open && (note || places.length > 0 || list) && (
        <div className="fo-menu">
          <button className="at-close" onClick={() => setOpen(false)}>Close</button>
          {note && <small>{note}</small>}
          {places.map((p) => <button key={p.id} className="fo-row" onClick={() => choose(p)}>{where(p)}</button>)}
          {list && (
            <>
              <div className="fo-h">Flying over {where(place)} in the next 24 hours</div>
              {!list.length && <small>No tracked object passes within 500 km in the next 24 hours.</small>}
              {list.map((t, i) => (
                <button key={t.d.id} className="fo-row at-row" onClick={() => track(t.d)}>
                  <b className="at-rank">{i + 1}</b>
                  <span>
                    <b>{t.d.name}</b> <small>NORAD {t.d.id}</small><br />
                    <small>{t.count} {t.count === 1 ? 'pass' : 'passes'} within 500 km · about {t.size.toFixed(2)} m</small><br />
                    <small>Closest: {Math.round(t.pass.km)} km away, {Math.round(t.pass.alt)} km up, {t.pass.time.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</small>
                  </span>
                </button>
              ))}
              <small>A relative ranking from our model, not a warning. The real chance of being hit is extremely small.</small>
            </>
          )}
        </div>
      )}
    </div>
  );
}
