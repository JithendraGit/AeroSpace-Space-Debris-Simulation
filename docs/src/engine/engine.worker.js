import { RE, MU, WE, F_EARTH, CD } from './constants.js';
import { jdNow, gmstAt } from './ephemeris.js';
import { ctx, setEpoch, breakdown, altitude } from './forces.js';
import { euler, rk2, rk4 } from './integrators.js';
import { elementsFrom } from './elements.js';
import { makeSatrec, sgp4State } from '../data/sgp4Truth.js';

const CAP = 3000, STEP_MIN = 5, STEP_MAX = 60, TYPES = ['fragment', 'rocket body', 'payload'];
let objs = [], jd0 = 0, t0ms = 0, gmst0 = 0, tSim = 0, tState = 0, reentered = 0, events = [];
let ready = false, booting = false, mode = { real: false, source: 'synthetic', skipped: 0, total: 0 };
const wrap = (r) => ((((r + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
const D = 180 / Math.PI;

async function loadCatalog() {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}data/debris.json`);
    if (!r.ok) return null;
    const d = await r.json();
    return Array.isArray(d) && d.length ? d : null;
  } catch { return null; }
}

// Real catalog: each object starts from its SGP4 state at the sim start time.
function initReal(list) {
  const date = new Date(t0ms);
  let skipped = 0;
  for (const d of list) {
    if (objs.length >= CAP) { skipped++; continue; }
    let st = null;
    try { st = sgp4State(makeSatrec(d), date); } catch { st = null; }
    if (!st) { skipped++; continue; }
    const s = Float64Array.of(st.r[0], st.r[1], st.r[2], st.v[0], st.v[1], st.v[2]);
        if (!d.type) { skipped++; continue; }              // no SATCAT record (e.g. Starlink on the decay list): not one of the four debris events
    if (!(altitude(s) > 200)) { skipped++; continue; } // reenters within hours; would die in the middle of a demo
    const ti = d.type === 'PAY' ? 2 : d.type === 'R/B' ? 1 : 0;
    // size from radar cross-section (rough: circular cross-section), mass from the same illustrative formula as before
    const size = d.rcs > 0 ? Math.min(12, Math.max(0.05, 2 * Math.sqrt(d.rcs / Math.PI))) : [0.2, 4, 2][ti];
    const mass = [50, 20, 40][ti] * size ** 3;
    let am = d.cdAm > 0 ? d.cdAm / CD : (0.6 * size * size) / mass; // area/mass; from BSTAR when available
    am = Math.min(1, Math.max(1e-4, am));
    objs.push({
      id: objs.length, norad: d.id, name: d.name, intl: d.intl, owner: d.owner, group: d.group, launch: d.launch, rcs: d.rcs, amFromBstar: d.cdAm > 0, real: true,
      am, size, mass, type: TYPES[ti], dead: false, s,
    });
  }
  mode = { real: true, source: 'celestrak', skipped, total: list.length };
  return objs.length > 0;
}

// Fallback: 3,000 synthetic objects (the original generator).
function initSynthetic() {
  objs = [];
  let seed = 12345; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < CAP; i++) {
    const q = r(), type = q < 0.7 ? 0 : q < 0.82 ? 1 : 2;
    const size = type === 0 ? 0.1 + r() * 0.5 : type === 1 ? 2 + r() * 8 : 0.5 + r() * 5.5; // metres
    const mass = [50, 20, 40][type] * size ** 3, am = (0.6 * size * size) / mass;            // am = area/mass
    const a = RE + 300 + r() ** 2 * 1500;
    const inc = (r() < 0.5 ? 51.6 + (r() - 0.5) * 6 : 82 + r() * 16) * Math.PI / 180;
    const raan = r() * 6.2832, u = r() * 6.2832, vc = Math.sqrt(MU / a) * (0.996 + r() * 0.01);
    const cu = Math.cos(u), su = Math.sin(u), cr = Math.cos(raan), sr = Math.sin(raan), ci = Math.cos(inc), si = Math.sin(inc);
    objs.push({
      id: i, real: false, am, size, mass, type: TYPES[type], dead: false,
      s: Float64Array.of(a * (cr * cu - sr * su * ci), a * (sr * cu + cr * su * ci), a * su * si,
        vc * (-cr * su - sr * cu * ci), vc * (-sr * su + cr * cu * ci), vc * cu * si),
    });
  }
  mode = { real: false, source: 'synthetic', skipped: 0, total: CAP };
}

async function boot() {
  if (booting || ready) return;
  booting = true;
  const list = await loadCatalog();
  t0ms = Date.now(); jd0 = jdNow(); gmst0 = gmstAt(jd0); setEpoch(jd0);
  objs = [];
  if (!(list && initReal(list))) initSynthetic();
  ready = true; booting = false;
  console.log(mode.real
    ? `[engine] REAL catalog: ${objs.length} objects (skipped ${mode.skipped})`
    : '[engine] synthetic fallback (could not load /data/debris.json)');
    postMessage({ type: 'ready', n: objs.length, ...mode, ids: objs.map((o) => o.norad ?? -1) });
}

function advance(h) {
  for (const o of objs) {
    if (o.dead) continue;
    rk4(o.s, h, o.am, ctx.flags);
    if (altitude(o.s) < 100) {
      o.dead = true; reentered++;
      const s = o.s, r = Math.hypot(s[0], s[1], s[2]);
      events.unshift({ id: o.id, t: tSim, lat: Math.asin(s[2] / r) * D, lon: wrap(Math.atan2(s[1], s[0]) - (gmst0 + WE * tSim)) * D });
      if (events.length > 8) events.pop();
    }
  }
}

// Compare Euler, midpoint and RK4 (all with a 60 s step) to a very fine RK4 reference.
function compare(id) {
  const o = objs[id]; if (!o || o.dead) return null;
  const fl = { zonal: true, drag: false, sun: false, moon: false, srp: false }; // forces that conserve energy
  const el = elementsFrom(o.s), every = 300, nS = Math.floor((3 * el.period) / every);
  const run = (method, h) => {
    const s = Float64Array.from(o.s), n = Math.round(every / h), out = [];
    for (let k = 0; k < nS; k++) { for (let j = 0; j < n; j++) method(s, h, 0, fl); out.push([s[0], s[1], s[2]]); }
    return out;
  };
  const ref = run(rk4, 2);
  const err = (m) => run(m, 60).map((p, k) => Math.max(1e-6, Math.hypot(p[0] - ref[k][0], p[1] - ref[k][1], p[2] - ref[k][2])));
  return { type: 'compare', id, period: el.period, hours: Array.from({ length: nS }, (_, k) => ((k + 1) * every) / 3600),
    euler: err(euler), rk2: err(rk2), rk4: err(rk4) };
}

onmessage = ({ data: m }) => {
  if (m.type === 'init') { boot(); return; }
  if (m.type === 'config') { Object.assign(ctx.flags, m.flags); ctx.solar = m.solar; return; }
    if (!ready) {
    if (m.type === 'tick') { // keep the main loop alive while the catalog loads: reply with an empty frame
      const buf = new Float32Array(CAP * 4);
      for (let i = 0; i < CAP; i++) buf.set([1e4, 1e4, 1e4, -1], i * 4);
      postMessage({ type: 'frame', buf, t: 0, gmst: 0, reentered: 0, events: [], info: null, sun: [1, 0, 0], n: 0, real: false }, [buf.buffer]);
    }
    return;
  }

  if (m.type === 'tick') {
    tSim += m.dt;
    if (tSim - tState >= STEP_MIN) {
      const span = tSim - tState, n = Math.ceil(span / STEP_MAX), h = span / n;
      setEpoch(jd0 + tSim / 86400);
      for (let k = 0; k < n; k++) advance(h);
      tState = tSim;
    }
    const tau = tSim - tState, gmst = gmst0 + WE * tSim, buf = new Float32Array(CAP * 4);
    const place = (o) => { // position nudged forward by the time since the last integration step
      const s = o.s, x = s[0] + s[3] * tau, y = s[1] + s[4] * tau, z = s[2] + s[5] * tau, r = Math.hypot(x, y, z), sn = z / r;
      return { x, y, z, r, alt: r - RE * (1 - F_EARTH * sn * sn) };
    };
    for (let i = 0; i < CAP; i++) {
      const o = objs[i];
      if (!o || o.dead) { buf.set([1e4, 1e4, 1e4, -1], i * 4); continue; } // unused slot = same marker as a dead object
      const p = place(o); buf.set([p.x / RE, p.z / RE, -p.y / RE, p.alt], i * 4);
    }
    const o = objs[m.selected]; let info = null;
    if (o) {
      const who = { real: o.real, norad: o.norad ?? null, name: o.name ?? null, intl: o.intl ?? null, owner: o.owner ?? null, group: o.group ?? null, launch: o.launch ?? null, rcs: o.rcs ?? null, amFromBstar: o.amFromBstar ?? null };
      if (o.dead) info = { id: o.id, dead: true, type: o.type, size: o.size, mass: o.mass, ...who };
      else {
        const p = place(o), s = o.s;
        info = { id: o.id, dead: false, type: o.type, size: o.size, mass: o.mass, am: o.am, alt: p.alt,
          lat: Math.asin(p.z / p.r), lon: Math.atan2(p.y, p.x) - gmst, vel: Math.hypot(s[3], s[4], s[5]),
          horizon: Math.acos(RE / p.r), elements: elementsFrom(s), breakdown: breakdown(s, o.am), ...who };
      }
    }
    const sh = ctx.sunHat; // Sun direction in scene axes (x, z, -y)
    postMessage({ type: 'frame', buf, t: tSim, gmst, reentered, events, info, sun: [sh[0], sh[2], -sh[1]],
      n: objs.length, real: mode.real }, [buf.buffer]);
  }

  if (m.type === 'track') { // ground track for the next 90 minutes, integrated with RK4 and every force on
    const o = objs[m.id]; if (!o || o.dead) return;
    const s = Float64Array.from(o.s), pts = [];
    for (let k = 0; k <= 180; k++) {
      pts.push(Math.asin(s[2] / Math.hypot(s[0], s[1], s[2])), Math.atan2(s[1], s[0]) - (gmst0 + WE * (tSim + k * 30)));
      rk4(s, 30, o.am, ctx.flags);
      if (altitude(s) < 100) break;
    }
    postMessage({ type: 'track', id: m.id, pts: new Float32Array(pts) });
  }
  if (m.type === 'compare') { const r = compare(m.id); if (r) postMessage(r); }
  if (m.type === 'mcinit') {
    const o = objs[m.id]; if (!o || o.dead) return;
    postMessage({ type: 'mcstate', s: Array.from(o.s), am: o.am, jd: jd0 + tSim / 86400, flags: { ...ctx.flags }, solar: ctx.solar });
  }
};
