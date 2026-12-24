// What-if reentry: starts at 120 km above the object's ground point, RK4 with J2 + rotating-atmosphere drag.
const MU = 3.986004418e14, RE = 6378137, J2 = 1.08263e-3, WE = 7.2921159e-5, D = Math.PI / 180;
const ATM = [[0,1.225,7249],[25,3.899e-2,6349],[40,3.972e-3,7554],[60,3.206e-4,7714],
  [80,1.905e-5,5799],[100,5.297e-7,5877],[120,2.438e-8,9473]]; // km, kg/m3, scale height m

function density(h) {
  const [h0, rho, H] = [...ATM].reverse().find(r => h >= r[0] * 1000) || ATM[0];
  return rho * Math.exp(-(h - h0 * 1000) / H);
}

function deriv([x, y, z, vx, vy, vz], beta) {
  const r = Math.hypot(x, y, z), g = -MU / r ** 3;
  const k = 1.5 * J2 * (RE / r) ** 2, q = 5 * (z / r) ** 2;
  const rx = vx + WE * y, ry = vy - WE * x;           // velocity relative to the air
  const d = -0.5 * density(r - RE) * Math.hypot(rx, ry, vz) / beta;
  return [vx, vy, vz,
    g * x * (1 + k * (1 - q)) + d * rx,
    g * y * (1 + k * (1 - q)) + d * ry,
    g * z * (1 + k * (3 - q)) + d * vz];
}

function rk4(s, dt, beta) {
  const add = (a, b, f) => a.map((v, i) => v + b[i] * f);
  const k1 = deriv(s, beta), k2 = deriv(add(s, k1, dt / 2), beta);
  const k3 = deriv(add(s, k2, dt / 2), beta), k4 = deriv(add(s, k3, dt), beta);
  return s.map((v, i) => v + dt / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

/** lat, lon, inclination in degrees; beta = ballistic coefficient kg/m2 */
export function simulateEntry({ lat, lon, inclination, beta, gamma = -1.2, ascending = true, dtScale = 1 }) {
  const maxLat = Math.min(inclination, 180 - inclination);
  const p = Math.max(-maxLat, Math.min(maxLat, lat)) * D, l = lon * D;
  let az = Math.asin(Math.max(-1, Math.min(1, Math.cos(inclination * D) / Math.cos(p))));
  if (!ascending) az = Math.PI - az;
  const r = RE + 120000, v = Math.sqrt(MU / r), g = gamma * D;
  const up = [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
  const east = [-Math.sin(l), Math.cos(l), 0];
  const north = [-Math.sin(p) * Math.cos(l), -Math.sin(p) * Math.sin(l), Math.cos(p)];
  const vel = up.map((u, i) => v * (Math.sin(g) * u + Math.cos(g) * (Math.sin(az) * east[i] + Math.cos(az) * north[i])));
  let s = [...up.map(u => u * r), ...vel], t = 0, at78 = null;
  const ground = () => ({
    lat: Math.asin(s[2] / Math.hypot(s[0], s[1], s[2])) / D,
    lon: ((Math.atan2(s[1], s[0]) - WE * t) / D + 540) % 360 - 180,
  });
  while (t < 20000) {
    const alt = Math.hypot(s[0], s[1], s[2]) - RE;
    if (!at78 && alt <= 78000) at78 = ground();
    if (alt <= 0) return { impact: ground(), breakup: at78, seconds: t };
    const dt = (alt < 45000 ? 0.1 : 0.5) * dtScale;
    s = rk4(s, dt, beta);
    t += dt;
  }
  return null;
}

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function find(geo, { lat, lon }) {
  return geo.features.find(({ geometry: g }) =>
    (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
      .some(([outer, ...holes]) => inRing(lon, lat, outer) && !holes.some(h => inRing(lon, lat, h))));
}

export function placeName(point, countries, states) {
  const c = find(countries, point);
  if (!c) return 'Open ocean';
  const st = find(states, point);
  const country = c.properties.ADMIN || c.properties.NAME;
  return st ? `${st.properties.name}, ${country}` : country;
}
