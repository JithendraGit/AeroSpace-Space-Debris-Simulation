import { useEffect, useMemo, useState } from 'react';
import { loadRealData } from '../data/realData.js';

const RE = 6378.137, BIN = 25;
const W = 300, H = 150, L = 34, R = 6, T = 8, B = 22;

export default function KesslerPanel() {
  const [cat, setCat] = useState(null);
  const [factor, setFactor] = useState(1);
  useEffect(() => { loadRealData().then(setCat); }, []);

  const bins = useMemo(() => {
    const list = cat?.debris;
    if (!list) return null;
    const m = new Map();
    for (const d of list) {
      if (!(d.perigeeKm > 100 && d.apogeeKm < 3000)) continue;
      const k = Math.floor((d.perigeeKm + d.apogeeKm) / 2 / BIN);
      m.set(k, (m.get(k) || 0) + 1);
    }
    if (!m.size) return null;
    const ks = [...m.keys()], lo = Math.min(...ks), hi = Math.max(...ks), out = [];
    for (let k = lo; k <= hi; k++) {
      const r0 = RE + k * BIN, r1 = r0 + BIN, V = (4 / 3) * Math.PI * (r1 ** 3 - r0 ** 3), N = m.get(k) || 0;
      out.push({ h0: k * BIN, N, n: N / V });
    }
    return out;
  }, [cat]);

  return (
    <section className="card">
      <h3>Debris density by altitude</h3>
      {!bins && <small>Loading real catalog...</small>}
      {bins && (() => {
        const peak = bins.reduce((a, b) => (b.n > a.n ? b : a), bins[0]);
        const bw = (W - L - R) / bins.length, ph = H - T - B;
        return (
          <>
            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }}>
              {bins.map((b, i) => (
                <rect key={b.h0} x={L + i * bw} y={T + (1 - b.n / peak.n) * ph} width={Math.max(1, bw - 1)}
                  height={(b.n / peak.n) * ph} fill={b === peak ? '#FF6B35' : '#4FD8E8'} opacity={b === peak ? 1 : 0.75} />
              ))}
              <text x={L - 4} y={T + 8} fontSize="8" fill="#aab" textAnchor="end">{(peak.n * 1e9).toFixed(1)}</text>
              <text x={L - 4} y={T + ph} fontSize="8" fill="#aab" textAnchor="end">0</text>
              <text x={L} y={H - 8} fontSize="8" fill="#aab">{bins[0].h0} km</text>
              <text x={W - R} y={H - 8} fontSize="8" fill="#aab" textAnchor="end">{bins[bins.length - 1].h0 + BIN} km</text>
            </svg>
            <small>
              Objects per 10⁹ km³ (y axis). Densest shell in this sample: {peak.h0} to {peak.h0 + BIN} km ({peak.N} objects).
            </small>
            <div style={{ marginTop: 8, fontSize: 12 }}>
              What if there were <b>{factor}×</b> as much debris?
              <input type="range" min="1" max="5" step="0.5" value={factor} onChange={(e) => setFactor(+e.target.value)}
                style={{ width: '100%' }} />
              Collision rate in the densest shell becomes about <b>{(factor * factor).toFixed(1)}×</b> (rate grows with density squared).
            </div>
            <small>
              Sample only: four breakup events, not the whole catalog. It shows where these clouds live, not the true overall collision risk. Altitude is the mean of perigee and apogee from mean elements.
            </small>
          </>
        );
      })()}
    </section>
  );
}