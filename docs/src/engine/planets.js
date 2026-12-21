// frontend/src/engine/planets.js
// JPL "Approximate Positions of the Planets", Table 1 (valid 1800-2050), E. M. Standish.
const D2R = Math.PI / 180;

// each element: [value at J2000, rate per century]; order: a, e, I, L, long.peri., long.node.
export const EMB = [[1.00000261, 0.00000562], [0.01671123, -0.00004392], [-0.00001531, -0.01294668], [100.46457166, 35999.37244981], [102.93768193, 0.32327364], [0.0, 0.0]];
export const PLANETS = [
  { name: 'Mercury', color: '#b9aaa0', size: 2.0, el: [[0.38709927, 0.00000037], [0.20563593, 0.00001906], [7.00497902, -0.00594749], [252.2503235, 149472.67411175], [77.45779628, 0.16047689], [48.33076593, -0.12534081]] },
  { name: 'Venus', color: '#f2e2b0', size: 3.0, el: [[0.72333566, 0.0000039], [0.00677672, -0.00004107], [3.39467605, -0.0007889], [181.9790995, 58517.81538729], [131.60246718, 0.00268329], [76.67984255, -0.27769418]] },
  { name: 'Mars', color: '#ff7a50', size: 2.6, el: [[1.52371034, 0.00001847], [0.0933941, 0.00007882], [1.84969142, -0.00813131], [-4.55343205, 19140.30268499], [-23.94362959, 0.44441088], [49.55953891, -0.29257343]] },
  { name: 'Jupiter', color: '#e8c9a0', size: 3.6, el: [[5.202887, -0.00011607], [0.04838624, -0.00013253], [1.30439695, -0.00183714], [34.39644051, 3034.74612775], [14.72847983, 0.21252668], [100.47390909, 0.20469106]] },
  { name: 'Saturn', color: '#e6d49a', size: 3.4, el: [[9.53667594, -0.0012506], [0.05386179, -0.00050991], [2.48599187, 0.00193609], [49.95424423, 1222.49362201], [92.59887831, -0.41897216], [113.66242448, -0.28867794]] },
  { name: 'Uranus', color: '#9fe3ea', size: 2.4, el: [[19.18916464, -0.00196176], [0.04725744, -0.00004397], [0.77263783, -0.00242939], [313.23810451, 428.48202785], [170.9542763, 0.40805281], [74.01692503, 0.04240589]] },
  { name: 'Neptune', color: '#5b7cff', size: 2.4, el: [[30.06992276, 0.00026291], [0.00859048, 0.00005105], [1.77004347, 0.00035372], [-55.12002969, 218.45945325], [44.96476227, -0.32241464], [131.78422574, -0.00508664]] },
];

export const elementsAt = (el, T) => el.map(([v0, rate]) => v0 + rate * T);

// Position in the J2000 ecliptic frame (AU) for given elements and mean anomaly (degrees).
export function posFromElements([a, e, I, , wbar, Om], Mdeg) {
  const w = wbar - Om;
  let M = Mdeg % 360;
  if (M > 180) M -= 360;
  if (M < -180) M += 360;
  const Mr = M * D2R;
  let E = Mr + e * Math.sin(Mr);
  for (let k = 0; k < 30; k++) {
    const dE = (Mr - (E - e * Math.sin(E))) / (1 - e * Math.cos(E));
    E += dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w * D2R), sw = Math.sin(w * D2R), cO = Math.cos(Om * D2R), sO = Math.sin(Om * D2R);
  const cI = Math.cos(I * D2R), sI = Math.sin(I * D2R);
  return [
    (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    (sw * sI) * xp + (cw * sI) * yp,
  ];
}

// Heliocentric position (AU, ecliptic J2000) at T centuries past J2000.
export function helio(el, T) {
  const e6 = elementsAt(el, T);
  return posFromElements(e6, e6[3] - e6[4]);
}

// One full orbit as points (AU), for drawing the orbit line.
export function orbitPoints(el, T, n = 360) {
  const e6 = elementsAt(el, T), out = [];
  for (let k = 0; k < n; k++) out.push(posFromElements(e6, (k * 360) / n));
  return out;
}