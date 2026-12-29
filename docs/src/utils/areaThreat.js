import { makeSatrec, sgp4State } from '../data/sgp4Truth.js';
import { gmstAt } from '../engine/ephemeris.js';

const D = Math.PI / 180;

// How much time an orbit of inclination i spends near latitude lat (0 if it never gets there)
function latitudeShare(lat, incl) {
  const i = Math.min(incl, 180 - incl) * D, p = Math.abs(lat) * D;
  if (p > i) return 0;
  const room = Math.max(Math.sin(i) ** 2 - Math.sin(p) ** 2, 0.002);   // limit the spike at the turning latitude
  return Math.cos(p) / (Math.PI * Math.sqrt(room));
}

function sizeOf(d) {
  if (d.rcs > 0) return Math.min(12, Math.max(0.05, 2 * Math.sqrt(d.rcs / Math.PI)));
  return d.type === 'PAY' ? 2 : d.type === 'R/B' ? 4 : 0.2;
}

// Nearest ground-track approach in the next 24 hours, sampled every 30 s
function closestPass(d, lat, lon) {
  const rec = makeSatrec(d), now = Date.now();
  let best = null;
  for (let t = 0; t <= 86400; t += 30) {
    const time = new Date(now + t * 1000), s = sgp4State(rec, time);
    if (!s) break;
    const [x, y, z] = s.r, r = Math.hypot(x, y, z);
    const la = Math.asin(z / r), lo = Math.atan2(y, x) - gmstAt(time.getTime() / 86400000 + 2440587.5);
    const cos = Math.sin(la) * Math.sin(lat * D) + Math.cos(la) * Math.cos(lat * D) * Math.cos(lo - lon * D);
    const km = 6371 * Math.acos(Math.max(-1, Math.min(1, cos)));
    if (!best || km < best.km) best = { km, time };
  }
  return best;
}

/** Top objects for a place: overflight share x how soon it may fall (low perigee) x size */
export function rankForPlace(debris, lat, lon, count = 5) {
  return debris
    .map((d) => {
      const size = sizeOf(d);
      const score = latitudeShare(lat, d.i) * Math.exp(-(d.perigeeKm - 200) / 120) * Math.sqrt(size);
      return { d, size, score };
    })
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map((t) => ({ ...t, pass: closestPass(t.d, lat, lon) }));
}
