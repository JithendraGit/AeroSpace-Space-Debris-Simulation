import { MU, RE } from './constants.js';

const clamp = (x) => Math.max(-1, Math.min(1, x));
const TAU = Math.PI * 2;

// Classical orbital elements from position and velocity.
export function elementsFrom(s) {
  const [x, y, z, vx, vy, vz] = s;
  const r = Math.hypot(x, y, z), v2 = vx * vx + vy * vy + vz * vz, rv = x * vx + y * vy + z * vz;
  const hx = y * vz - z * vy, hy = z * vx - x * vz, hz = x * vy - y * vx, h = Math.hypot(hx, hy, hz);
  const ex = ((v2 - MU / r) * x - rv * vx) / MU, ey = ((v2 - MU / r) * y - rv * vy) / MU, ez = ((v2 - MU / r) * z - rv * vz) / MU;
  const e = Math.hypot(ex, ey, ez), energy = v2 / 2 - MU / r, a = -MU / (2 * energy);
  const inc = Math.acos(clamp(hz / h));
  let raan = Math.atan2(hx, -hy); if (raan < 0) raan += TAU;
  const nx = -hy, ny = hx, nn = Math.hypot(nx, ny);
  let argp = nn > 1e-9 && e > 1e-9 ? Math.acos(clamp((nx * ex + ny * ey) / (nn * e))) : 0;
  if (ez < 0) argp = TAU - argp;
  let nu = e > 1e-9 ? Math.acos(clamp((ex * x + ey * y + ez * z) / (e * r))) : 0;
  if (rv < 0) nu = TAU - nu;
  return { a, e, inc, raan, argp, nu, energy, period: TAU * Math.sqrt((a * a * a) / MU), rp: a * (1 - e) - RE, ra: a * (1 + e) - RE };
}