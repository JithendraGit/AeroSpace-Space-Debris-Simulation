import { useEffect, useMemo, useRef, useState } from 'react';
import { useSim } from '../state/simulationStore.js';
import { useLayout } from '../state/layoutStore.js';
import { loadRealData } from '../data/realData.js';

const TYPE_LABEL = { DEB: 'Debris', PAY: 'Payload', 'R/B': 'Rocket body', UNK: 'Unknown' };
const GROUP_LABEL = { 'fengyun-1c': 'FENGYUN 1C', 'iridium-33': 'IRIDIUM 33', 'cosmos-2251': 'COSMOS 2251', 'cosmos-1408': 'COSMOS 1408', decaying: 'Decay list' };
const ALIAS = {
  DEB: ['deb', 'debris', 'fragment', 'fragments', 'piece', 'pieces'],
  PAY: ['pay', 'payload', 'payloads', 'sat', 'satellite', 'satellites'],
  'R/B': ['r/b', 'rb', 'rocket', 'rockets', 'booster', 'stage', 'body', 'bodies'],
  UNK: ['unk', 'unknown'],
};

function typeOf(tok) {
  for (const [type, words] of Object.entries(ALIAS)) {
    if (words.includes(tok)) return type;
    if (tok.length >= 3 && words.some((w) => w.length > tok.length && w.startsWith(tok))) return type;
  }
  return null;
}
function parse(q) {
  const types = new Set(), words = []; let decaying = false;
  for (const t of q.toLowerCase().split(/[\s,]+/).filter(Boolean)) {
    if (/^dec(ay|aying)?$/.test(t) || /^re-?ent/.test(t)) { decaying = true; continue; }
    const ty = typeOf(t);
    if (ty) { types.add(ty); continue; }
    words.push(t);
  }
  return { types, words, decaying };
}
function subseq(h, w) { let i = 0; for (const c of h) { if (c === w[i]) i++; if (i === w.length) return true; } return false; }

function search(items, q) {
  const { types, words, decaying } = parse(q), out = [];
  for (const it of items) {
    if (types.size && !types.has(it.d.type)) continue;
    if (decaying && !it.d.decaying) continue;
    let s = 0, ok = true;
    for (const w of words) {
      if (it.hay.includes(w)) s += it.nameLc.startsWith(w) ? 5 : 3;
      else if (w.length >= 3 && subseq(it.hay, w)) s += 1;
      else { ok = false; break; }
    }
    if (ok) out.push({ it, s });
  }
  out.sort((a, b) => b.s - a.s || (b.it.d.type !== 'DEB') - (a.it.d.type !== 'DEB') || (b.it.d.rcs || 0) - (a.it.d.rcs || 0));
  return out.map((o) => o.it);
}

export default function FindObject() {
  const mode = useSim((s) => s.mode), view = useSim((s) => s.view), ids = useSim((s) => s.catalogIds);
  const trackId = useSim((s) => s.trackId), selected = useSim((s) => s.selected), info = useSim((s) => s.info);
  const [cat, setCat] = useState(null), [q, setQ] = useState(''), [open, setOpen] = useState(false), [cur, setCur] = useState(0);
  const boxRef = useRef(null);

  useEffect(() => { loadRealData().then(setCat); }, []);
  useEffect(() => {
    const h = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, []);

  const items = useMemo(() => {
    if (!cat?.debris || !ids) return [];
    const idx = new Map(ids.map((nid, i) => [nid, i]));
    return cat.debris.filter((d) => idx.has(d.id)).map((d) => ({
      d, i: idx.get(d.id), nameLc: d.name.toLowerCase(),
      hay: `${d.name} ${d.id} ${d.intl || ''} ${GROUP_LABEL[d.group] || ''} ${d.owner || ''}`.toLowerCase(),
    }));
  }, [cat, ids]);

  const counts = useMemo(() => {
    const c = {}; items.forEach((x) => { c[x.d.type || 'UNK'] = (c[x.d.type || 'UNK'] || 0) + 1; }); return c;
  }, [items]);

  const popular = useMemo(() => ({
    nonDeb: items.filter((x) => x.d.type && x.d.type !== 'DEB').sort((a, b) => (b.d.rcs || 0) - (a.d.rcs || 0)).slice(0, 5),
    largest: [...items].sort((a, b) => (b.d.rcs || 0) - (a.d.rcs || 0)).slice(0, 5),
    lowest: [...items].sort((a, b) => a.d.perigeeKm - b.d.perigeeKm).slice(0, 5),
  }), [items]);

  if (mode !== 'orbit' || view !== 'earth') return null;

  const q0 = q.trim();
  const res = q0 ? search(items, q0) : null;
  let off = 0;
  const groups = res ? [] : [
    { title: 'Popular to track', list: popular.nonDeb },
    { title: 'Largest by radar size', list: popular.largest },
    { title: 'Lowest orbits (closest to reentry)', list: popular.lowest },
  ].filter((g) => g.list.length).map((g) => { const o = off; off += g.list.length; return { ...g, off: o }; });
  const flat = res ? res.slice(0, 8) : groups.flatMap((g) => g.list);
  const tracking = trackId != null && selected === trackId;

  function pick(it) {
    const st = useSim.getState();
    st.setSelected(it.i); st.setTrack(it.i);
    useLayout.getState().patch('inspector', { hidden: false });
    setOpen(false); setQ(''); setCur(0);
  }
  const random = () => { if (items.length) pick(items[Math.floor(Math.random() * items.length)]); };

  const Row = ({ it, i }) => (
    <button className={'fo-row' + (i === cur ? ' cur' : '')} onMouseEnter={() => setCur(i)} onPointerDown={(e) => { e.preventDefault(); /* same code that was in onClick */ }}>
      <span className="fo-main"><b>{it.d.name}</b><small>NORAD {it.d.id}</small></span>
      <span className="fo-sub">
        <span className={'fo-type t-' + (it.d.type || 'UNK').replace('/', '')}>{TYPE_LABEL[it.d.type] || 'Unknown'}</span>
        <small>{Math.round(it.d.perigeeKm)} to {Math.round(it.d.apogeeKm)} km · {GROUP_LABEL[it.d.group] || it.d.group}</small>
      </span>
    </button>
  );

  return (
    <div className="find" ref={boxRef}>
      <div className="find-in">
        <input value={q} placeholder="Find object: name, NORAD number, DEB / PAY / R/B..."
          onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); setCur(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setCur((c) => Math.min(flat.length - 1, c + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setCur((c) => Math.max(0, c - 1)); }
            else if (e.key === 'Enter' && flat[cur]) pick(flat[cur]);
            else if (e.key === 'Escape') { setOpen(false); e.target.blur(); }
          }} />
        {q && <button onPointerDown={(e) => { e.preventDefault(); /* same code that was in onClick */ }}
      </div>
      {tracking && (
        <div className="fo-track">
          Tracking <b>{info?.name || 'object'}</b>{info?.norad ? ` (NORAD ${info.norad})` : ''}
          <button onPointerDown={(e) => { e.preventDefault(); /* same code that was in onClick */ }}>Stop</button>
        </div>
      )}
      {open && (
        <div className="fo-menu">
          {!items.length && <small>{ids ? 'The real catalog is not loaded, so there is nothing to search.' : 'Loading the catalog...'}</small>}
          {!!items.length && !res && (
            <>
              <div className="fo-chips">
                <button onPointerDown={(e) => { e.preventDefault(); /* same code that was in onClick */ }}</button>
                <button onPointerDown={(e) => { e.preventDefault(); /* same code that was in onClick */ }}>Payloads ({counts.PAY || 0})</button>
                <button onPointerDown={(e) => { e.preventDefault(); /* same code that was in onClick */ }}</button>
                {['FENGYUN 1C', 'IRIDIUM 33', 'COSMOS 2251', 'COSMOS 1408'].map((g) => <button key={g} onPointerDown={(e) => { e.preventDefault(); /* same code that was in onClick */ }}
                <button onPointerDown={(e) => { e.preventDefault(); /* same code that was in onClick */ }}>Surprise me</button>
              </div>
              {groups.map((g) => (
                <div key={g.title}><div className="fo-h">{g.title}</div>{g.list.map((it, k) => <Row key={it.d.id} it={it} i={g.off + k} />)}</div>
              ))}
              <small>{items.length.toLocaleString()} objects tracked by this simulation.</small>
            </>
          )}
          {!!items.length && res && (
            <>
              {res.length === 0 && <small>No matches. Try fewer letters, a NORAD number, or deb / pay / r/b.</small>}
              {flat.map((it, i) => <Row key={it.d.id} it={it} i={i} />)}
              {res.length > 8 && <small>{res.length - 8} more matches. Keep typing to narrow it down.</small>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
