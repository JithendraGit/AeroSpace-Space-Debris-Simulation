import { accel } from './forces.js';

const A = new Float64Array(3), tmp = new Float64Array(6);
const k1 = new Float64Array(6), k2 = new Float64Array(6), k3 = new Float64Array(6), k4 = new Float64Array(6);

function deriv(s, am, k, fl) {
  k[0] = s[3]; k[1] = s[4]; k[2] = s[5];
  accel(s, am, A, fl);
  k[3] = A[0]; k[4] = A[1]; k[5] = A[2];
}

// s = [x, y, z, vx, vy, vz] in km and km/s. Each method advances s in place by h seconds.
export function euler(s, h, am, fl) {
  deriv(s, am, k1, fl);
  for (let i = 0; i < 6; i++) s[i] += h * k1[i];
}

export function rk2(s, h, am, fl) { // midpoint method
  deriv(s, am, k1, fl);
  for (let i = 0; i < 6; i++) tmp[i] = s[i] + 0.5 * h * k1[i];
  deriv(tmp, am, k2, fl);
  for (let i = 0; i < 6; i++) s[i] += h * k2[i];
}

export function rk4(s, h, am, fl) { // classic fourth-order Runge-Kutta
  deriv(s, am, k1, fl);
  for (let i = 0; i < 6; i++) tmp[i] = s[i] + 0.5 * h * k1[i];
  deriv(tmp, am, k2, fl);
  for (let i = 0; i < 6; i++) tmp[i] = s[i] + 0.5 * h * k2[i];
  deriv(tmp, am, k3, fl);
  for (let i = 0; i < 6; i++) tmp[i] = s[i] + h * k3[i];
  deriv(tmp, am, k4, fl);
  for (let i = 0; i < 6; i++) s[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
}