import { useEffect, useState } from 'react';
import { useSim } from '../state/simulationStore.js';
import { loadRealData } from '../data/realData.js';
import { simulateEntry, placeName } from '../engine/whereItLands.js';

let borders = null;
function loadBorders() {
  const get = (f) => fetch(`${import.meta.env.BASE_URL}data/${f}`).then((r) => r.json());
  if (!borders) borders = Promise.all([get('countries.json'), get('states.json')])
    .catch((e) => { borders = null; throw e; });
  return borders;
}
const fmt = (p) => `${Math.abs(p.lat).toFixed(1)}° ${p.lat >= 0 ? 'N' : 'S'}, ${Math.abs(p.lon).toFixed(1)}° ${p.lon >= 0 ? 'E' : 'W'}`;

export default function LandingPlace() {
  const impact = useSim((s) => s.impact);
  const [out, setOut] = useState(null);

  useEffect(() => {
    let live = true;
    setOut(null);
    if (!impact) return undefined;
    const { info, model } = impact;
    (async () => {
      const [cat, [countries, states]] = await Promise.all([loadRealData(), loadBorders()]);
      const d = cat.debris?.find((x) => x.id === info.norad);
      if (!d) throw new Error('no catalog entry');
      const run = simulateEntry({ lat: info.lat * 180 / Math.PI, lon: info.lon * 180 / Math.PI, inclination: d.i, beta: model.beta });
      const lands = model.nSurv > 0;
      const point = lands ? run.impact : run.breakup;
      if (live) setOut({ lands, point, place: placeName(point, countries, states) });
    })().catch(() => { if (live) setOut({ error: true }); });
    return () => { live = false; };
  }, [impact]);

  if (!impact) return null;
  return (
    <div style={{ border: '1px solid #ff6b35', borderRadius: 8, padding: 12, marginBottom: 12 }}>
      {!out && 'Running RK4 reentry...'}
      {out?.error && 'Place name is not available for this object.'}
      {out && !out.error && (
        <>
          <div>{out.lands ? 'Surviving pieces would land near' : 'It would burn up above'}</div>
          <b style={{ color: '#ffb627', fontSize: 20 }}>{out.place}</b>
          <div>{fmt(out.point)}</div>
          <small>What-if scenario: reentry starting above its current position. Not a prediction.</small>
        </>
      )}
    </div>
  );
}
