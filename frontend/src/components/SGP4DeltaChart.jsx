import { useEffect, useMemo, useState } from 'react';
import { useSim } from '../state/simulationStore.js';
import { loadRealData } from '../data/realData.js';
import { computeSgp4Delta } from '../data/sgp4Compare.js';

const COLORS = { pm: '#8899aa', zonal: '#4FD8E8', drag: '#FFB627', full: '#FF6B35' };
const W = 300, H = 170, L = 40, R = 8, T = 8, B = 24;

function Chart({ res }) {
  const all = res.series.flatMap((s) => s.err.filter((v) => v !== null && v > 0));
  if (!all.length) return <small>No comparable points (object may have reentered).</small>;
  const lo = Math.floor(Math.log10(Math.min(...all))), top = Math.max(Math.ceil(Math.log10(Math.max(...all))), lo + 1);
  const hMax = res.hours[res.hours.length - 1];
  const x = (h) => L + (h / hMax) * (W - L - R);
  const y = (v) => T + (1 - (Math.log10(Math.max(v, 10 ** lo)) - lo) / (top - lo)) * (H - T - B);
  const decades = []; for (let k = lo; k <= top; k++) decades.push(k);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }}>
      {decades.map((k) => (
        <g key={k}>
          <line x1={L} x2={W - R} y1={y(10 ** k)} y2={y(10 ** k)} stroke="#ffffff22" />
          <text x={L - 4} y={y(10 ** k) + 3} fontSize="8" fill="#aab" textAnchor="end">{10 ** k} km</text>
        </g>
      ))}
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <text key={f} x={x(f * hMax)} y={H - 8} fontSize="8" fill="#aab" textAnchor="middle">{Math.round(f * hMax)} h</text>
      ))}
      {res.series.map((s) => (
        <polyline key={s.key} fill="none" stroke={COLORS[s.key]} strokeWidth="1.6"
          points={s.err.map((v, k) => (v === null || v <= 0 ? null : `${x(res.hours[k])},${y(v)}`)).filter(Boolean).join(' ')} />
      ))}
    </svg>
  );
}

export default function SGP4DeltaChart() {
  const info = useSim((s) => s.info);
  const solar = useSim((s) => s.solar);
  const [catalog, setCatalog] = useState(null);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { loadRealData().then(setCatalog); }, []);
  const norad = info && info.real ? info.norad : null;
  useEffect(() => { setRes(null); }, [norad]);
  const rec = useMemo(() => (catalog?.debris ? catalog.debris.find((d) => d.id === norad) ?? null : null), [catalog, norad]);

  const run = () => {
    setBusy(true);
    setTimeout(() => {
      try { setRes(computeSgp4Delta(rec, { solar })); } catch (e) { setRes({ error: String(e) }); }
      setBusy(false);
    }, 20);
  };

  return (
    <section className="card">
      <h3>SGP4 vs our RK4 (24 h)</h3>
      {!info && <small>Click a dot to select an object.</small>}
      {info && !info.real && <small>This object is synthetic, so there is no SGP4 reference for it.</small>}
      {info && info.real && !rec && <small>Loading catalog record...</small>}
      {rec && (
        <>
          <small>{rec.name} (NORAD {rec.id}). Element set epoch: {rec.epoch}</small>
          <div style={{ margin: '6px 0' }}>
            <button onClick={run} disabled={busy}>{busy ? 'Computing...' : 'Run comparison'}</button>
          </div>
        </>
      )}
      {res?.error && <small>{res.error}</small>}
      {res && !res.error && (
        <>
          <Chart res={res} />
          {res.series.map((s) => {
            const last = [...s.err].reverse().find((v) => v !== null);
            return (
              <div key={s.key} style={{ fontSize: 11 }}>
                <span style={{ color: COLORS[s.key] }}>■</span> {s.label}: {last === undefined ? 'reentered' : `${last.toFixed(2)} km at the end`}
              </div>
            );
          })}
          <small>
            This is a difference, not an error. SGP4 is itself a model (mean elements, WGS-72 constants, drag from the
            fitted B*), so neither curve is ground truth. Both start from the same SGP4 state.
          </small>
        </>
      )}
    </section>
  );
}