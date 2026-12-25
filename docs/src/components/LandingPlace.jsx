import { useEffect, useState } from 'react';
import { useSim } from '../state/simulationStore.js';
import { loadRealData } from '../data/realData.js';
import { placeName } from '../engine/whereItLands.js';

let borders = null;
function loadBorders() {
  const get = (f) => fetch(`${import.meta.env.BASE_URL}data/${f}`).then((r) => r.json());
  if (!borders) borders = Promise.all([get('countries.json'), get('states.json')])
    .catch((e) => { borders = null; throw e; });
  return borders;
}
const fmt = (p) => `${Math.abs(p.lat).toFixed(1)}° ${p.lat >= 0 ? 'N' : 'S'}, ${Math.abs(p.lon).toFixed(1)}° ${p.lon >= 0 ? 'E' : 'W'}`;
const LABEL = { 0.7: 'Less drag', 1: 'Best estimate', 1.3: 'More drag' };

export default function LandingPlace({ onResult }) {
  const impact = useSim((s) => s.impact);
  const [out, setOut] = useState(null);

  useEffect(() => {
    let live = true, worker = null;
    setOut(null);
    if (!impact) return undefined;
    const fail = () => { if (live) setOut({ error: true }); };
    Promise.all([loadRealData(), loadBorders()]).then(([cat, [countries, states]]) => {
      if (!live) return;
      const d = cat.debris?.find((x) => x.id === impact.info.norad);
      if (!d) { fail(); return; }
      worker = new Worker(new URL('../engine/predict.worker.js', import.meta.url), { type: 'module' });
      worker.onerror = fail;
      worker.onmessage = ({ data }) => {
        if (!live) return;
        if (data.error) { fail(); return; }
        const runs = data.runs.map((r) => (r.days === null ? r : { ...r, place: placeName(r, countries, states) }));
        setOut({ runs });
        onResult?.(runs);
      };
      worker.postMessage(d);
    }).catch(fail);
    return () => { live = false; worker?.terminate(); };
  }, [impact]);

  if (!impact) return null;
  const falls = out?.runs?.filter((r) => r.days !== null) || [];
  return (
    <div style={{ border: '1px solid #ff6b35', borderRadius: 8, padding: 12, marginBottom: 12 }}>
      <b>RK4 reentry prediction</b>
      {!out && <div>Flying the orbit forward up to 90 days...</div>}
      {out?.error && <div>No prediction is available for this object.</div>}
      {out?.runs && !falls.length && (
        <div>Still in orbit after 90 days (about {Math.round(out.runs[1].alt)} km up), so no impact place can be predicted.</div>
      )}
      {falls.length > 0 && out.runs.map((r) => (
        <div key={r.k} style={{ marginTop: 8 }}>
          <small>{LABEL[r.k]}</small>
          {r.days === null ? <div>Still in orbit after 90 days</div> : (
            <>
              <div style={{ color: '#ffb627', fontWeight: 700 }}>{r.place}</div>
              <small>{fmt(r)}, in {r.days.toFixed(1)} days</small>
            </>
          )}
        </div>
      ))}
      {falls.length > 0 && <small>Point under the 78 km breakup height. Small drag changes move it a long way.</small>}
    </div>
  );
}
