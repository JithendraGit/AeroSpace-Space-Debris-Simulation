import { useSim } from '../state/simulationStore.js';

const W = 270, H = 130, L = 28, R = 8, T = 8, B = 22;

export default function ImpactFacts() {
  const mode = useSim((s) => s.mode), impact = useSim((s) => s.impact), tel = useSim((s) => s.telemetry);
  const m = impact?.model;
  if (mode !== 'impact' || !m?.entry) return null;

  const pts = m.entry.pts.filter((p) => p.h <= 120);
  const gMax = Math.max(m.peak.decelG, 0.1);
  const clampH = (h) => Math.min(120, Math.max(0, h));
  const x = (h) => L + ((120 - clampH(h)) / 120) * (W - L - R);
  const yv = (v) => T + (1 - v / 8) * (H - T - B);
  const yg = (g) => T + (1 - g / gMax) * (H - T - B);
  const path = (fy, key) => pts.map((p) => `${x(p.h)},${fy(p[key])}`).join(' ');
  const alt = tel && typeof tel.alt === 'number' ? tel.alt : null;

  return (
    <div className="ifacts">
      <h4>What happens to this object</h4>
      <small>{m.material}</small>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block', marginTop: 6 }}>
        <polyline fill="none" stroke="#4FD8E8" strokeWidth="1.6" points={path(yv, 'v')} />
        <polyline fill="none" stroke="#FFB627" strokeWidth="1.4" points={path(yg, 'g')} />
        {m.breakupAlt != null && (
          <g>
            <line x1={x(m.breakupAlt)} x2={x(m.breakupAlt)} y1={T} y2={H - B} stroke="#ff5a5a" strokeDasharray="3 3" />
            <text x={x(m.breakupAlt)} y={T + 8} fontSize="8" fill="#ff8a8a" textAnchor="middle">breakup</text>
          </g>
        )}
        <line x1={x(m.peak.heatAlt)} x2={x(m.peak.heatAlt)} y1={T} y2={H - B} stroke="#FF6B35" strokeDasharray="1 3" />
        {alt != null && <line x1={x(alt)} x2={x(alt)} y1={T} y2={H - B} stroke="#ffffff" strokeWidth="1.2" />}
        <text x={L} y={H - 8} fontSize="8" fill="#aab">120 km</text>
        <text x={W - R} y={H - 8} fontSize="8" fill="#aab" textAnchor="end">ground</text>
        <text x={L - 3} y={T + 8} fontSize="8" fill="#4FD8E8" textAnchor="end">8</text>
        <text x={L - 3} y={H - B} fontSize="8" fill="#4FD8E8" textAnchor="end">0</text>
      </svg>
      <small>
        <span style={{ color: '#4FD8E8' }}>speed (km/s)</span>, <span style={{ color: '#FFB627' }}>slowing (peak {m.peak.decelG.toFixed(1)} g)</span>, dotted orange: peak heating. White line: where the animation is now.
      </small>
      <div className="ifp" aria-label="Pieces">
        {m.pieces.slice(0, 60).map((p, i) => {
          const s = Math.min(26, Math.max(5, 5 + 5 * Math.log10(1 + 10 * p.m)));
          return <span key={i} title={`${p.m.toFixed(2)} kg, ${p.survives ? 'survives' : 'burns up'}`}
            style={{ width: s, height: s, background: p.survives ? '#FF6B35' : '#8899aa' }} />;
        })}
      </div>
      <small>Each circle is a piece (bigger is heavier). Orange reaches the ground; grey burns up.</small>
      <ul>
        {m.story.map((s, i) => <li key={i}>{s}</li>)}
      </ul>
      <small>
        Illustrative model: a simple one-dimensional ballistic entry with an exponential atmosphere. Not validated against NASA DAS or real reentry data.
      </small>
    </div>
  );
}