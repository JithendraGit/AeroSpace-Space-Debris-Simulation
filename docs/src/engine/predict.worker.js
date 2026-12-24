// Flies one object forward from its current orbit with the simulation's own RK4 and force model.
import { CD, WE } from './constants.js';
import { jdNow, gmstAt } from './ephemeris.js';
import { setEpoch, altitude } from './forces.js';
import { rk4 } from './integrators.js';
import { makeSatrec, sgp4State } from '../data/sgp4Truth.js';

const DAYS = 90, D = 180 / Math.PI;

function areaToMass(d) { // same estimate as engine.worker.js
  const ti = d.type === 'PAY' ? 2 : d.type === 'R/B' ? 1 : 0;
  const size = d.rcs > 0 ? Math.min(12, Math.max(0.05, 2 * Math.sqrt(d.rcs / Math.PI))) : [0.2, 4, 2][ti];
  const mass = [50, 20, 40][ti] * size ** 3;
  const am = d.cdAm > 0 ? d.cdAm / CD : (0.6 * size * size) / mass;
  return Math.min(1, Math.max(1e-4, am));
}

function fly(start, am, jd0) {
  const s = Float64Array.from(start), gmst0 = gmstAt(jd0);
  let t = 0, lastEpoch = -Infinity;
  while (t < DAYS * 86400) {
    if (t - lastEpoch > 3600) { setEpoch(jd0 + t / 86400); lastEpoch = t; }
    const alt = altitude(s);
    if (alt <= 78) {
      const r = Math.hypot(s[0], s[1], s[2]);
      const lon = ((Math.atan2(s[1], s[0]) - (gmst0 + WE * t)) * D % 360 + 540) % 360 - 180;
      return { days: t / 86400, lat: Math.asin(s[2] / r) * D, lon };
    }
    const h = alt > 250 ? 30 : alt > 150 ? 10 : 2; // smaller steps as the air thickens
    rk4(s, h, am);
    t += h;
  }
  return { days: null, alt: altitude(s) };
}

onmessage = ({ data: d }) => {
  const now = new Date(), st = sgp4State(makeSatrec(d), now);
  if (!st) { postMessage({ error: true }); return; }
  const start = [...st.r, ...st.v], am = areaToMass(d);
  // drag is the biggest unknown, so fly it with 30% less, the estimate, and 30% more
  postMessage({ runs: [0.7, 1, 1.3].map((k) => ({ k, ...fly(start, am * k, jdNow()) })) });
};
