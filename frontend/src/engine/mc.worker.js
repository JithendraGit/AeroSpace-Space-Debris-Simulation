import { ctx, setEpoch, altitude } from './forces.js';
import { rk4 } from './integrators.js';

// Monte Carlo reentry forecast: many futures for one object, with uncertain drag area and solar activity.
const RUNS = 30, HORIZON_DAYS = 60;

onmessage = ({ data: m }) => {
  Object.assign(ctx.flags, m.flags);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const times = [];
  for (let k = 0; k < RUNS; k++) {
    ctx.solar = m.solar * (0.6 + 1.4 * rnd());       // solar activity from 0.6x to 2.0x
    const am = m.am * (1 + (rnd() - 0.5) * 0.6);      // drag area-to-mass uncertain by +/-30%
    const s = Float64Array.from(m.s); let t = 0, nextEpoch = 0, dead = false;
    while (t < HORIZON_DAYS * 86400) {
      if (t >= nextEpoch) { setEpoch(m.jd + t / 86400); nextEpoch += 3600; }
      const alt = altitude(s), h = alt < 250 ? 20 : alt < 450 ? 60 : 120;
      rk4(s, h, am, ctx.flags); t += h;
      if (altitude(s) < 100) { dead = true; break; }
    }
    times.push(dead ? t / 86400 : null);
    postMessage({ type: 'progress', done: k + 1, total: RUNS });
  }
  postMessage({ type: 'mc', times, horizonDays: HORIZON_DAYS });
};