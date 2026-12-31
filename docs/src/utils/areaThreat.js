import { makeSatrec, sgp4State } from '../data/sgp4Truth.js';
import { gmstAt } from '../engine/ephemeris.js';

const D = Math.PI / 180, RE = 6371;
export const NEAR_KM = 500; // a pass counts if the point under the object comes this close

function sizeOf(d) {
  if (d.rcs > 0) return Math.min(12, Math.max(0.05, 2 * Math.sqrt(d.rcs / Math.PI)));
  return d.type === 'PAY' ? 2 : d.type === 'R/B' ? 4 : 0.2;
}

// Ground distance (km) and height (km) of an object relative to the place at one moment
function look(rec, ms, lat, lon) {
  const s = sgp4State(rec, new Date(ms));
  if (!s) return null;
  const [x, y, z] = s.r, r = Math.hypot(x, y, z);
  const la = Math.asin(z / r), lo = Math.atan2(y, x) - gmstAt(ms / 86400000 + 2440587.5);
  const cos = Math.sin(la) * Math.sin(lat * D) + Math.cos(la) * Math.cos(lat * D) * Math.cos(lo - lon * D);
  if (r - RE < 120) return null; // below this it has reentered, so later positions mean nothing
  return { km: RE * Math.acos(Math.max(-1, Math.min(1, cos))), alt: r - RE, ms };
}

// Every pass within NEAR_KM during the next 24 hours: a coarse sweep, then 5 s steps around each approach
function passesOver(d, lat, lon, start) {
  const rec = makeSatrec(d), passes = [];
  let best = null;
  const finish = () => {
    if (!best) return;
    let fine = best;
    for (let ms = best.ms - 60000; ms <= best.ms + 60000; ms += 5000) {
      const p = look(rec, ms, lat, lon);
      if (p && p.km < fine.km) fine = p;
    }
    if (fine.km <= NEAR_KM) passes.push(fine);
    best = null;
  };
  for (let t = 0; t <= 86400; t += 60) {
    const p = look(rec, start + t * 1000, lat, lon);
    if (!p) break;
    if (p.km < NEAR_KM + 300) { if (!best || p.km < best.km) best = p; } else finish();
  }
  finish();
  return passes;
}

/**
 * Objects that actually fly over this place in the next 24 hours, most concerning first.
 * Each pass counts more the closer it is; low and large objects weigh more.
 */
export function rankForPlace(debris, lat, lon, count = 5, start = Date.now()) {
  const out = [];
  for (const d of debris) {
    const reach = Math.min(d.i, 180 - d.i);
    if (Math.abs(lat) > reach + NEAR_KM / 111) continue; // its orbit never gets near this latitude
    if (!look(makeSatrec(d), start, lat, lon)) continue; // already fallen since the last data download
    const passes = passesOver(d, lat, lon, start);
    if (!passes.length) continue;
    const pass = passes.reduce((a, b) => (b.km < a.km ? b : a));
    const size = sizeOf(d);
    const closeness = passes.reduce((sum, p) => sum + Math.exp(-((p.km / 250) ** 2)), 0);
    const low = 0.15 + Math.exp(-Math.max(0, pass.alt - 200) / 150);
    const score = closeness * low * (0.6 + 0.4 * Math.min(1, Math.sqrt(size)));
    out.push({ d, size, score, count: passes.length, pass: { km: pass.km, alt: pass.alt, time: new Date(pass.ms) } });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, count);
}
