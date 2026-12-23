// frontend/src/utils/impactModel.js
// Illustrative impact model v2. NOT validated against NASA DAS/ORSAT or real reentry data.
// For each object: a simple 1-D ballistic entry (exponential atmosphere, drag + gravity), a breakup rule
// based on dynamic pressure, a seeded fragment swarm, and a simple survival rule per piece.
const MU = 3.986004418e14, R0 = 6378137, CD = 2.2;

function rng(seed) { // mulberry32
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TYPE = {
  fragment: { material: 'aluminium-alloy fragment', breakQ: Infinity, pDense: 0, palette: { core: '#fff1d6', mid: '#ffb457', glow: '#ff7a2a' } },
  'rocket body': { material: 'aluminium tank shell with steel and titanium fittings', breakQ: 400, pDense: 0.2, palette: { core: '#fff4e0', mid: '#ffa24a', glow: '#ff6a1f' } },
  payload: { material: 'mixed spacecraft: aluminium, steel, titanium, electronics', breakQ: 600, pDense: 0.16, palette: { core: '#f4f8ff', mid: '#ffc27a', glow: '#ff7f3a' } },
};

// 1-D ballistic entry from 120 km. beta = m / (Cd A) in kg/m^2. Returns samples every 2 s.
function entryTrajectory(beta, rn, gamma0) {
  const dt = 0.25;
  let t = 0, h = 120000, x = 0, v = 0.998 * Math.sqrt(MU / (R0 + h)), g = gamma0, next = 0;
  const pts = [];
  while (h > 3000 && v > 120 && t < 6000) {
    const rho = 1.225 * Math.exp(-h / 7200), r = R0 + h, gr = MU / (r * r);
    const D = (rho * v * v) / (2 * beta);
    if (t >= next) {
      pts.push({ t, h: h / 1000, v: v / 1000, g: D / 9.80665, q: 0.5 * rho * v * v,
        flux: 1.7415e-4 * Math.sqrt(rho / rn) * v ** 3, x: x / 1000 }); // Sutton-Graves stagnation heating (relative measure)
      next += 2;
    }
    v += (-D + gr * Math.sin(g)) * dt;
    g = Math.min(1.45, g + (((gr - (v * v) / r) * Math.cos(g)) / v) * dt);
    h -= v * Math.sin(g) * dt;
    x += v * Math.cos(g) * (R0 / r) * dt;
    t += dt;
  }
  return { pts, tEnd: t };
}

export function computeImpact(info) {
  const size = info.size;                          // metres (estimated)
  const mass = info.mass ?? 50 * size ** 3;        // kg (estimated)
  const type = TYPE[info.type] ? info.type : 'fragment';
  const T = TYPE[type];
  const rand = rng(((info.norad ?? info.id ?? 0) * 2654435761) ^ 0x9e3779b9);

  const area = Math.PI * (size / 2) ** 2;
  const beta = Math.min(5000, Math.max(1, info.am > 0 ? 1 / (CD * info.am) : mass / (CD * area)));
  const gamma0Deg = 0.25 + 1.1 * rand();           // illustrative entry angle below horizontal
  const traj = entryTrajectory(beta, Math.max(0.03, size / 2), (gamma0Deg * Math.PI) / 180);
  const pts = traj.pts.length ? traj.pts : [{ t: 0, h: 120, v: 7.8, g: 0, q: 0, flux: 0, x: 0 }];

  let pk = pts[0], pg = pts[0];
  for (const p of pts) { if (p.flux > pk.flux) pk = p; if (p.g > pg.g) pg = p; }
  const intensity = Math.min(1, Math.max(0, Math.log10(Math.max(pk.flux, 1) / 2e5) / 1.5));
  const heatFactor = Math.min(1.6, Math.max(0.7, Math.sqrt(pk.flux / 5e5)));

  // breakup: only sizeable payloads/rocket bodies, when dynamic pressure passes the type threshold
  const canBreak = type !== 'fragment' && mass >= 20;
  const bp = canBreak ? pts.find((p) => p.h < 110 && p.q >= T.breakQ) || null : null;

  const sizeSurv = size < 0.5 ? 0 : size < 1.5 ? 0.1 : 0.25;  // single-piece rule (as in the first model)
  const pieces = [];
  if (bp) {
    const n = Math.min(60, Math.max(12, Math.round(10 + 10 * Math.log10(mass))));
    const raw = Array.from({ length: n }, () => Math.pow(1 - rand() * 0.98, -1.6)); // power-law piece sizes
    const sum = raw.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) {
      const m = (mass * raw[i]) / sum, dense = rand() < T.pDense;
      const survives = dense ? m >= 0.8 * heatFactor : m >= 60;   // dense steel/titanium survives; aluminium/electronics rarely
      pieces.push({
        m, dense, survives, keep: survives ? (dense ? 0.85 : 0.4) : 0,
        burnAlt: survives ? null : Math.max(35, bp.h - 3 - 8 * Math.log10(1 + m / 0.1)),
        along: rand() - 0.5, across: rand() - 0.5, delay: rand(),
      });
    }
    pieces.sort((a, b) => b.m - a.m);
  } else {
    const survives = sizeSurv > 0;
    pieces.push({ m: mass, dense: false, survives, keep: sizeSurv, burnAlt: survives ? null : Math.max(45, pk.h - 4), along: 0, across: 0, delay: 0 });
  }

  const surv = pieces.filter((p) => p.survives);
  const survMass = surv.reduce((a, p) => a + p.m * p.keep, 0);
  const survFrac = survMass / mass;
  const nSurv = surv.length;

  // expected casualties: NASA-style casualty area (person 0.36 m^2 + piece area), world-average population density
  const popPerKm2 = 16;
  let ec = 0;
  for (const p of surv) {
    const mr = p.m * p.keep, rho = p.dense ? 5000 : 1500;
    const d = Math.cbrt((6 * mr) / (Math.PI * rho)), A = (Math.PI * d * d) / 4;
    ec += (0.6 + Math.sqrt(A)) ** 2 * 1e-6 * popPerKm2;
  }

  const burns = pieces.filter((p) => !p.survives).map((p) => p.burnAlt);
  const story = [
    `Enters at about ${gamma0Deg.toFixed(1)} degrees below horizontal with a ballistic coefficient of ${Math.round(beta)} kg/m² (illustrative).`,
    `Peak heating near ${pk.h.toFixed(0)} km; peak slowing of ${pg.g.toFixed(1)} g near ${pg.h.toFixed(0)} km.`,
  ];
  if (bp) {
    story.push(`Breaks apart at about ${bp.h.toFixed(0)} km into ${pieces.length} pieces; the largest is ${pieces[0].m.toFixed(1)} kg.`);
    story.push(nSurv > 0
      ? `${nSurv} of ${pieces.length} pieces survive (dense steel or titanium parts); the rest burn up between ${Math.round(Math.min(...burns))} and ${Math.round(Math.max(...burns))} km.`
      : 'Every piece burns up before reaching the ground.');
  } else if (type !== 'fragment' && mass >= 20) {
    story.push('It heats and slows before the air load is strong enough to tear it apart, so it melts away as one piece high up.');
  } else {
    story.push(nSurv > 0
      ? 'It does not break into a swarm. Part of it may survive as one ablated chunk (illustrative).'
      : 'A piece this small does not break into a swarm. It heats and melts away as one piece.');
  }

  const step = Math.max(1, Math.ceil(pts.length / 600));
  return {
    // fields used by the existing panel and scene (unchanged meaning)
    id: info.id, size, mass, survFrac, survMass, nSurv, ec,
    oneIn: ec > 0 ? Math.round(1 / ec) : null,
    len: Math.min(1500, 150 + 120 * size),         // footprint length, km (illustrative)
    wid: 20 + 6 * size,                            // footprint width, km (illustrative)
    sizeClass: size < 0.5 ? 'tiny' : size < 1.5 ? 'small' : 'large',
    speed: info.vel,
    visSurvivors: nSurv === 0 ? 0 : Math.min(nSurv, Math.max(2, Math.round(36 * survFrac))),
    seed: (info.id || 0) + 11,
    // where on Earth the object is (from the simulation) and an illustrative travel direction
    lat: info.lat ?? 0.35,
    lon: ((((info.lon ?? 0.8) + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI,
    heading: 40 + 100 * rand(),
    // new, per-object fields
    type, material: T.material, beta, palette: T.palette, intensity,
    entry: { pts: pts.filter((_, i) => i % step === 0), gamma0Deg, durationS: traj.tEnd },
    peak: { heatFlux: pk.flux, heatAlt: pk.h, heatT: pk.t, decelG: pg.g, decelAlt: pg.h },
    breakupAlt: bp ? bp.h : null, breakupT: bp ? bp.t : null,
    pieces, story,
  };
}
