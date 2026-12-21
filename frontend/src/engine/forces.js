import { RE, MU, MU_SUN, MU_MOON, J, WE, F_EARTH, P_SR, CD, CR, DEG } from './constants.js';
import { sunPos, moonPos } from './ephemeris.js';
import { dragDensity } from './atmosphere.js';

// Shared settings and the current Sun and Moon positions (km, inertial frame).
export const ctx = {
  flags: { zonal: true, drag: true, sun: true, moon: true, srp: true },
  solar: 1, sun: [1.5e8, 0, 0], moon: [3.8e5, 0, 0], sunHat: [1, 0, 0], bulge: [1, 0, 0], sunN3: 3.4e24, moonN3: 5.7e16,
};
const RE_POW = [0, 0, RE ** 2, RE ** 3, RE ** 4];

export function setEpoch(jd) {
  sunPos(jd, ctx.sun); moonPos(jd, ctx.moon);
  const sn = Math.hypot(ctx.sun[0], ctx.sun[1], ctx.sun[2]), mn = Math.hypot(ctx.moon[0], ctx.moon[1], ctx.moon[2]);
  ctx.sunHat = [ctx.sun[0] / sn, ctx.sun[1] / sn, ctx.sun[2] / sn];
  ctx.sunN3 = sn ** 3; ctx.moonN3 = mn ** 3;
  const c = Math.cos(30 * DEG), s = Math.sin(30 * DEG), h = ctx.sunHat;
  ctx.bulge = [h[0] * c - h[1] * s, h[0] * s + h[1] * c, h[2]];
}

export function altitude(s) {
  const r = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]), sn = s[2] / r;
  return r - RE * (1 - F_EARTH * sn * sn);
}

// Every term below ADDS its acceleration (km/s^2) into out[0..2].
export function gravity(s, out) {
  const r2 = s[0] * s[0] + s[1] * s[1] + s[2] * s[2], r3 = r2 * Math.sqrt(r2);
  out[0] -= MU * s[0] / r3; out[1] -= MU * s[1] / r3; out[2] -= MU * s[2] / r3;
}

// Zonal harmonics (Earth's equatorial bulge and pear shape), degrees nmin..nmax.
// Gradient of U = -mu*Jn*RE^n*Pn(z/r)/r^(n+1), using Legendre polynomial recursion.
const P = new Float64Array(5), DP = new Float64Array(5);
export function zonal(s, out, nmin, nmax) {
  const x = s[0], y = s[1], z = s[2], r = Math.sqrt(x * x + y * y + z * z), ir = 1 / r, ir2 = ir * ir, sn = z * ir;
  P[0] = 1; DP[0] = 0; P[1] = sn; DP[1] = 1;
  for (let n = 2; n <= nmax; n++) {
    P[n] = ((2 * n - 1) * sn * P[n - 1] - (n - 1) * P[n - 2]) / n;
    DP[n] = sn * DP[n - 1] + n * P[n - 1];
  }
  let F = Math.pow(ir, nmin + 1);
  for (let n = nmin; n <= nmax; n++) {
    const k = -MU * J[n] * RE_POW[n] * F, q = (-(n + 1) * P[n] - DP[n] * sn) * ir2;
    out[0] += k * q * x; out[1] += k * q * y;
    out[2] += k * (-(n + 1) * P[n] * z * ir2 + DP[n] * (1 - sn * sn) * ir);
    F *= ir;
  }
}

// Drag against an atmosphere that rotates with Earth. am = area / mass in m^2/kg.
export function drag(s, am, out) {
  const x = s[0], y = s[1], z = s[2], r = Math.sqrt(x * x + y * y + z * z), sn = z / r;
  const alt = r - RE * (1 - F_EARTH * sn * sn);
  if (alt > 1500) return;
  const rho = dragDensity(alt, x / r, y / r, z / r, ctx.bulge, ctx.solar);
  const wx = s[3] + WE * y, wy = s[4] - WE * x, wz = s[5];
  const k = -0.5 * rho * CD * am * 1000 * Math.sqrt(wx * wx + wy * wy + wz * wz);
  out[0] += k * wx; out[1] += k * wy; out[2] += k * wz;
}

// Third-body gravity (tidal term): mu * (direct pull - pull on Earth itself).
export function third(s, out, mu, b, bn3) {
  const dx = b[0] - s[0], dy = b[1] - s[1], dz = b[2] - s[2], d2 = dx * dx + dy * dy + dz * dz, d3 = d2 * Math.sqrt(d2);
  out[0] += mu * (dx / d3 - b[0] / bn3); out[1] += mu * (dy / d3 - b[1] / bn3); out[2] += mu * (dz / d3 - b[2] / bn3);
}

// Sunlight pressure with a cylindrical Earth shadow.
export function srp(s, am, out) {
  const h = ctx.sunHat, dot = s[0] * h[0] + s[1] * h[1] + s[2] * h[2];
  if (dot < 0) {
    const px = s[0] - dot * h[0], py = s[1] - dot * h[1], pz = s[2] - dot * h[2];
    if (px * px + py * py + pz * pz < RE * RE) return; // in Earth's shadow
  }
  const k = P_SR * CR * am * 1e-3;
  out[0] -= k * h[0]; out[1] -= k * h[1]; out[2] -= k * h[2];
}

export function accel(s, am, out, fl = ctx.flags) {
  out[0] = out[1] = out[2] = 0;
  gravity(s, out);
  if (fl.zonal) zonal(s, out, 2, 4);
  if (fl.drag) drag(s, am, out);
  if (fl.sun) third(s, out, MU_SUN, ctx.sun, ctx.sunN3);
  if (fl.moon) third(s, out, MU_MOON, ctx.moon, ctx.moonN3);
  if (fl.srp) srp(s, am, out);
}

// Size of each push on one object, in m/s^2 (for the Perturbation Lab).
export function breakdown(s, am) {
  const t = new Float64Array(3), rows = [];
  const term = (name, fn) => { t.fill(0); fn(t); rows.push({ name, a: Math.hypot(t[0], t[1], t[2]) * 1000 }); };
  term('Earth gravity (point mass)', (o) => gravity(s, o));
  term('Earth bulge (J2)', (o) => zonal(s, o, 2, 2));
  term('Earth shape, higher terms (J3, J4)', (o) => zonal(s, o, 3, 4));
  term('Atmospheric drag', (o) => drag(s, am, o));
  term('Sun gravity (tidal)', (o) => third(s, o, MU_SUN, ctx.sun, ctx.sunN3));
  term('Moon gravity (tidal)', (o) => third(s, o, MU_MOON, ctx.moon, ctx.moonN3));
  term('Sunlight pressure', (o) => srp(s, am, o));
  return rows;
}