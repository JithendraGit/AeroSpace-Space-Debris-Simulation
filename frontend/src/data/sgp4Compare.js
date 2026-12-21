// frontend/src/data/sgp4Compare.js
// Real SGP4 vs our RK4, same start state (SGP4 at "now"), 24 h, forces added layer by layer.
import { ctx, setEpoch, altitude } from '../engine/forces.js';
import { rk4 } from '../engine/integrators.js';
import { CD } from '../engine/constants.js';
import { jdNow } from '../engine/ephemeris.js';
import { makeSatrec, sgp4State } from './sgp4Truth.js';

const OFF = { zonal: false, drag: false, sun: false, moon: false, srp: false };
const VARIANTS = [
  { key: 'pm', label: 'Point mass only', fl: { ...OFF } },
  { key: 'zonal', label: '+ J2-J4', fl: { ...OFF, zonal: true } },
  { key: 'drag', label: '+ drag', fl: { ...OFF, zonal: true, drag: true } },
  { key: 'full', label: '+ Sun, Moon, SRP (full)', fl: { zonal: true, drag: true, sun: true, moon: true, srp: true } },
];

export function computeSgp4Delta(rec, { solar = 1, hours = 24, sampleSec = 600, stepSec = 30 } = {}) {
  const satrec = makeSatrec(rec);
  const t0 = Date.now(), jd0 = jdNow();
  const st0 = sgp4State(satrec, new Date(t0));
  if (!st0) return { error: 'SGP4 could not propagate this object right now (it may have decayed).' };

  const am = rec.cdAm > 0 ? Math.min(1, Math.max(1e-4, rec.cdAm / CD)) : 0.01;
  const nS = Math.floor((hours * 3600) / sampleSec), n = Math.round(sampleSec / stepSec);
  const truth = [];
  for (let k = 1; k <= nS; k++) truth.push(sgp4State(satrec, new Date(t0 + k * sampleSec * 1000)));

  const prevSolar = ctx.solar; ctx.solar = solar;
  const series = VARIANTS.map((v) => {
    const s = Float64Array.of(...st0.r, ...st0.v), err = [];
    let alive = true;
    for (let k = 0; k < nS; k++) {
      if (alive) {
        setEpoch(jd0 + (k * sampleSec) / 86400);
        for (let j = 0; j < n; j++) rk4(s, stepSec, am, v.fl);
        if (altitude(s) < 100) alive = false;
      }
      const tr = truth[k];
      err.push(alive && tr ? Math.hypot(s[0] - tr.r[0], s[1] - tr.r[1], s[2] - tr.r[2]) : null);
    }
    return { key: v.key, label: v.label, err };
  });
  ctx.solar = prevSolar;

  return {
    name: rec.name, norad: rec.id, epoch: rec.epoch, am,
    hours: Array.from({ length: nS }, (_, k) => ((k + 1) * sampleSec) / 3600),
    series,
  };
}