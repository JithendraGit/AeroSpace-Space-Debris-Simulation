// frontend/src/utils/massModel.js
// How mass changes the forces on a debris object. Used by the Mass lab panel and the chatbot.
import { CD } from '../engine/constants.js';

const RE = 6378.137, YEAR = 3.15576e7;
export const V_COLLISION = 10;               // km/s, assumed typical closing speed in low Earth orbit
export const CATASTROPHIC_J_PER_KG = 40000;  // about 40 J per gram of target (common breakup criterion; verify before citing)

export const rowValue = (info, name) => info?.breakdown?.find((r) => r.name === name)?.a ?? null;

// Accelerations in m/s^2. Only drag and sunlight pressure depend on mass (area over mass).
export function forceRows(info, k = 1) {
  return (info?.breakdown || []).map((r) => {
    const scales = r.name === 'Atmospheric drag' || r.name === 'Sunlight pressure';
    return { name: r.name, now: r.a, withK: scales ? r.a / k : r.a, scales };
  });
}

export function ballistic(info, k = 1) {
  const am = info.am / k;                    // area over mass, m^2/kg
  return { am, bc: 1 / (CD * am) };          // ballistic coefficient m/(Cd*A), kg/m^2
}

// Rough, order-of-magnitude lifetime: scale height / current decay rate. Circular-orbit approximation.
export function lifetime(info, k = 1) {
  const drag = rowValue(info, 'Atmospheric drag');
  if (!(drag > 0)) return { years: Infinity };
  const a = (RE + info.alt) * 1000, v = info.vel * 1000;
  const dadt = (2 * (drag / k) * a) / v;                       // m/s, from da/dt = -2 f a / v
  const H = Math.min(100, Math.max(25, 0.1 * info.alt));       // assumed scale height, km
  return { years: (H * 1000) / dadt / YEAR, H, metersPerYear: dadt * YEAR };
}

export function energy(massKg, vKms = V_COLLISION) {
  const E = 0.5 * massKg * (vKms * 1000) ** 2;
  return { E, mj: E / 1e6, tntKg: E / 4.184e6, targetKg: E / CATASTROPHIC_J_PER_KG };
}

export function massEstimates(info) {
  const ok = info.real && info.amFromBstar && info.rcs > 0 && info.am > 1e-4 && info.am < 1;
  return { bySize: info.mass, byBstar: ok ? info.rcs / info.am : null };
}

export const fmtNum = (x, d = 2) => x.toLocaleString(undefined, { maximumSignificantDigits: d });
export const fmtSci = (x) => (x === 0 ? '0' : x.toExponential(1));
export function fmtYears(y) {
  if (!isFinite(y)) return 'no measurable drag';
  if (y < 1 / 365) return 'under a day';
  if (y < 1) return `about ${Math.round(y * 365)} days`;
  if (y > 1e6) return 'over a million years';
  return `about ${y.toLocaleString(undefined, { maximumSignificantDigits: 1 })} years`;
}