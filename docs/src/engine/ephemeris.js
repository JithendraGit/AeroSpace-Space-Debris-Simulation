import { RE, AU, DEG } from './constants.js';

export const jdNow = () => Date.now() / 86400000 + 2440587.5;
const centuries = (jd) => (jd - 2451545.0) / 36525;

// Greenwich sidereal angle (rad): how far Earth has rotated relative to the stars.
export function gmstAt(jd) {
  const d = jd - 2451545.0;
  return ((((280.46061837 + 360.98564736629 * d) % 360) + 360) % 360) * DEG;
}

// Low-precision Sun position, km (Vallado, Algorithm 29).
export function sunPos(jd, out) {
  const T = centuries(jd);
  const lm = 280.460 + 36000.771 * T, M = (357.5277233 + 35999.05034 * T) * DEG;
  const lam = (lm + 1.914666471 * Math.sin(M) + 0.019994643 * Math.sin(2 * M)) * DEG;
  const r = (1.000140612 - 0.016708617 * Math.cos(M) - 0.000139589 * Math.cos(2 * M)) * AU;
  const eps = (23.439291 - 0.0130042 * T) * DEG;
  out[0] = r * Math.cos(lam);
  out[1] = r * Math.cos(eps) * Math.sin(lam);
  out[2] = r * Math.sin(eps) * Math.sin(lam);
  return out;
}

// Low-precision Moon position, km (Vallado, Algorithm 31).
export function moonPos(jd, out) {
  const T = centuries(jd), s = (a) => Math.sin(a * DEG), c = (a) => Math.cos(a * DEG);
  const lam = (218.32 + 481267.8813 * T + 6.29 * s(134.9 + 477198.85 * T) - 1.27 * s(259.2 - 413335.38 * T)
    + 0.66 * s(235.7 + 890534.23 * T) + 0.21 * s(269.9 + 954397.70 * T) - 0.19 * s(357.5 + 35999.05 * T)
    - 0.11 * s(186.5 + 966404.05 * T)) * DEG;
  const phi = (5.13 * s(93.3 + 483202.03 * T) + 0.28 * s(228.2 + 960400.87 * T) - 0.28 * s(318.3 + 6003.18 * T)
    - 0.17 * s(217.6 - 407332.20 * T)) * DEG;
  const par = (0.9508 + 0.0518 * c(134.9 + 477198.85 * T) + 0.0095 * c(259.2 - 413335.38 * T)
    + 0.0078 * c(235.7 + 890534.23 * T) + 0.0028 * c(269.9 + 954397.70 * T)) * DEG;
  const eps = (23.439291 - 0.0130042 * T) * DEG, r = RE / Math.sin(par);
  out[0] = r * Math.cos(phi) * Math.cos(lam);
  out[1] = r * (Math.cos(eps) * Math.cos(phi) * Math.sin(lam) - Math.sin(eps) * Math.sin(phi));
  out[2] = r * (Math.sin(eps) * Math.cos(phi) * Math.sin(lam) + Math.cos(eps) * Math.sin(phi));
  return out;
}