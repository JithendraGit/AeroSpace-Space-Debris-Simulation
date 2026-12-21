// Exponential atmosphere table (base height km, density kg/m^3, scale height km), after Vallado.
const H0 = [0, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 180, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900, 1000];
const R0 = [1.225, 3.899e-2, 1.774e-2, 3.972e-3, 1.057e-3, 3.206e-4, 8.770e-5, 1.905e-5, 3.396e-6, 5.297e-7, 9.661e-8, 2.438e-8, 8.484e-9, 3.845e-9, 2.070e-9, 5.464e-10, 2.789e-10, 7.248e-11, 2.418e-11, 9.518e-12, 3.725e-12, 1.585e-12, 6.967e-13, 1.454e-13, 3.614e-14, 1.170e-14, 5.245e-15, 3.019e-15];
const SH = [7.249, 6.349, 6.682, 7.554, 8.382, 7.714, 6.549, 5.799, 5.382, 5.877, 7.263, 9.473, 12.636, 16.149, 22.523, 29.740, 37.105, 45.546, 53.628, 53.298, 58.515, 60.828, 63.822, 71.835, 88.667, 124.64, 181.05, 268.0];
const LAST = H0.length - 1;

export function density(h) {
  if (h <= 0) return R0[0];
  let i = 0;
  while (i < LAST && h >= H0[i + 1]) i++;
  return R0[i] * Math.exp(-(h - H0[i]) / SH[i]);
}

// Simplified stand-in for Harris-Priester / NRLMSISE-00:
// a day-side density bulge (peaks about 30 degrees behind the Sun) plus a solar activity multiplier
// that grows with height. rx, ry, rz is the satellite's unit position vector, b is the bulge direction.
export function dragDensity(h, rx, ry, rz, b, solar) {
  let rho = density(h);
  if (h > 120) rho *= 1 + 0.6 * Math.pow(0.5 * (1 + rx * b[0] + ry * b[1] + rz * b[2]), 3);
  if (h > 200) rho *= Math.pow(solar, Math.min(1, (h - 200) / 200));
  return rho;
}