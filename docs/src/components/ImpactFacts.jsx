import { useSim } from '../state/simulationStore.js';

const W = 280, H = 140, L = 30, R = 8, T = 8, B = 22;
const ROWS = [120, 100, 85, 70, 50, 30, 11];
const rho = (h) => 1.225 * Math.exp(-h / 7.2);
const LAYERS = [
  { n: 'Thermosphere', r: '85 km and up', d: 'Air is so thin the object barely feels it. Reentry begins here.', min: 85 },
  { n: 'Mesosphere', r: '50 to 85 km', d: 'Most meteors burn here. The air is dense enough to heat things to melting.', min: 50 },
  { n: 'Stratosphere', r: '12 to 50 km', d: 'Most of the energy is gone; surviving pieces slow to a fall.', min: 12 },
  { n: 'Troposphere', r: '0 to 12 km', d: 'The weather layer, where airliners fly. Pieces fall at terminal speed.', min: 0 },
];

function ptAt(pts, h) {
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].h <= h) {
      const a = pts[i - 1], b = pts[i], u = (a.h - h) / ((a.h - b.h) || 1);
      return { v: a.v + (b.v - a.v) * u, g: a.g + (b.g - a.g) * u, flux: a.flux + (b.flux - a.flux) * u, q: a.q + (b.q - a.q) * u };
    }
  }
  return null;
}
const sci = (x) => x.toExponential(1);
const Gauge = ({ label, value, max, text, color }) => (
  <div className="gl"><span>{label}</span><div className="gb"><i style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }} /></div><b>{text}</b></div>
);

export default function ImpactFacts() {
  const impact = useSim((s) => s.impact), tel = useSim((s) => s.telemetry), phase = useSim((s) => s.phase);
  const m = impact?.model;
  if (!m?.entry) return null;

  const pts = m.entry.pts, alt = tel && typeof tel.alt === 'number' ? tel.alt : null;
  const lowest = m.breakupAlt ?? (m.pieces[0]?.burnAlt ?? m.peak.heatAlt);
  const gMax = Math.max(m.peak.decelG, 0.1), fMax = Math.max(m.peak.heatFlux, 1), qMax = Math.max(...pts.map((p) => p.q), 1);
  const clampH = (h) => Math.min(120, Math.max(0, h));
  const x = (h) => L + ((120 - clampH(h)) / 120) * (W - L - R);
  const yv = (v) => T + (1 - v / 8) * (H - T - B), yg = (g) => T + (1 - g / gMax) * (H - T - B);
  const path = (fy, key) => pts.filter((p) => p.h <= 120).map((p) => `${x(p.h)},${fy(p[key])}`).join(' ');
  const live = phase <= 1 && alt != null ? ptAt(pts, alt) : null;
  const layer = alt == null ? null : LAYERS.find((l) => alt >= l.min);

  return (
    <div className="ifacts">
      <h4>Live reentry data</h4>
      <small>{m.material}</small>

      <div className="gauges">
        <Gauge label="Altitude" value={alt ?? 0} max={120} text={alt != null ? `${alt} km` : '-'} color="#4FD8E8" />
        <Gauge label="Speed" value={tel?.speed ?? 0} max={8} text={tel ? `${tel.speed} km/s` : '-'} color="#4FD8E8" />
        <Gauge label="Air density" value={alt != null ? Math.log10(rho(alt) / 1e-8) : 0} max={Math.log10(1.225 / 1e-8)} text={alt != null ? `${sci(rho(alt))} kg/m³` : '-'} color="#8a8cff" />
        <Gauge label="Air pressure on it" value={live ? live.q : 0} max={qMax} text={live ? `${live.q < 1000 ? live.q.toFixed(0) : (live.q / 1000).toFixed(1) + ' k'}Pa` : '-'} color="#FFB627" />
        <Gauge label="Slowing" value={live ? live.g : 0} max={gMax} text={live ? `${live.g.toFixed(2)} g` : '-'} color="#FFB627" />
        <Gauge label="Heating" value={live ? live.flux : 0} max={fMax} text={live ? `${(live.flux / 1e6).toFixed(2)} MW/m²` : '-'} color="#FF6B35" />
      </div>
      {phase >= 2 && <small>Gauges show the intact object up to breakup or burn-up. After that, each piece follows its own path.</small>}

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
      <small><span style={{ color: '#4FD8E8' }}>speed (km/s)</span>, <span style={{ color: '#FFB627' }}>slowing (peak {m.peak.decelG.toFixed(1)} g)</span>, dotted: peak heating, white: now.</small>

      <h5 className="st-h">What it feels along the way</h5>
      <table className="st-tab"><thead><tr><td>Alt</td><td>Air (kg/m³)</td><td>Speed</td><td>Slow</td><td>Heat</td></tr></thead><tbody>
        {ROWS.map((h) => {
          const p = h >= lowest ? ptAt(pts, h) : null;
          return (
            <tr key={h} className={alt != null && Math.abs(alt - h) < 6 ? 'now' : ''}>
              <td>{h} km</td><td>{sci(rho(h))}</td>
              <td>{p ? `${p.v.toFixed(1)}` : '-'}</td><td>{p ? `${p.g.toFixed(1)} g` : '-'}</td><td>{p ? `${(p.flux / 1e6).toFixed(2)}` : '-'}</td>
            </tr>
          );
        })}
      </tbody></table>
      <small>Speed in km/s, heating in MW/m². A dash means the intact object is already gone at that altitude.</small>

      <h5 className="st-h">Atmosphere layers</h5>
      <div className="layers">
        {LAYERS.map((l) => (
          <div key={l.n} className={'ly' + (layer && layer.n === l.n ? ' on' : '')}><b>{l.n}</b> <small>{l.r}</small><div>{l.d}</div></div>
        ))}
      </div>

      <div className="ifp" aria-label="Pieces">
        {m.pieces.slice(0, 60).map((p, i) => {
          const s = Math.min(26, Math.max(5, 5 + 5 * Math.log10(1 + 10 * p.m)));
          return <span key={i} title={`${p.m.toFixed(2)} kg, ${p.survives ? 'survives' : 'burns up'}`} style={{ width: s, height: s, background: p.survives ? '#FF6B35' : '#8899aa' }} />;
        })}
      </div>
      <small>Each circle is a piece (bigger is heavier). Orange reaches the ground; grey burns up.</small>
      <small>Illustrative model: a simple one-dimensional ballistic entry with an exponential atmosphere. Not validated against NASA DAS or real reentry data.</small>
    </div>
  );
}
