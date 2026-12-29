// SolarBackdrop.js: Sun, Moon (true distance and size) and Mercury-Neptune (real directions).
// Planet elements: JPL "Approximate Positions of the Planets", Table 1 (1800-2050), E. M. Standish.
import * as THREE from 'three';
import { useSim } from '../state/simulationStore.js';
import { sunPos, moonPos, jdNow } from '../engine/ephemeris.js';

const D2R = Math.PI / 180;
const EPS = 23.43928 * D2R;     // obliquity of the ecliptic at J2000
const RE = 6378.137;
const MOON_R = 1737.4 / RE;     // Moon radius in Earth radii
const DIST = 150;               // radius of the ecliptic guide line
// log-compressed so order and spacing stay readable: Neptune (30 AU) really is much farther than Mars
const farness = (au) => 90 + 65 * Math.log1p(au);
const RADII = { Mercury: 0.38, Venus: 0.95, Mars: 0.53, Jupiter: 11.2, Saturn: 9.45, Uranus: 4.0, Neptune: 3.9 };

// each element: [value at J2000, rate per century]; order: a, e, I, L, long.peri., long.node.
const EMB = [[1.00000261, 0.00000562], [0.01671123, -0.00004392], [-0.00001531, -0.01294668], [100.46457166, 35999.37244981], [102.93768193, 0.32327364], [0.0, 0.0]];
const PLANETS = [
  { name: 'Mercury', color: '#b9aaa0', size: 2.0, el: [[0.38709927, 0.00000037], [0.20563593, 0.00001906], [7.00497902, -0.00594749], [252.2503235, 149472.67411175], [77.45779628, 0.16047689], [48.33076593, -0.12534081]] },
  { name: 'Venus', color: '#f2e2b0', size: 3.0, el: [[0.72333566, 0.0000039], [0.00677672, -0.00004107], [3.39467605, -0.0007889], [181.9790995, 58517.81538729], [131.60246718, 0.00268329], [76.67984255, -0.27769418]] },
  { name: 'Mars', color: '#ff7a50', size: 2.6, el: [[1.52371034, 0.00001847], [0.0933941, 0.00007882], [1.84969142, -0.00813131], [-4.55343205, 19140.30268499], [-23.94362959, 0.44441088], [49.55953891, -0.29257343]] },
  { name: 'Jupiter', color: '#e8c9a0', size: 3.6, el: [[5.202887, -0.00011607], [0.04838624, -0.00013253], [1.30439695, -0.00183714], [34.39644051, 3034.74612775], [14.72847983, 0.21252668], [100.47390909, 0.20469106]] },
  { name: 'Saturn', color: '#e6d49a', size: 3.4, el: [[9.53667594, -0.0012506], [0.05386179, -0.00050991], [2.48599187, 0.00193609], [49.95424423, 1222.49362201], [92.59887831, -0.41897216], [113.66242448, -0.28867794]] },
  { name: 'Uranus', color: '#9fe3ea', size: 2.4, el: [[19.18916464, -0.00196176], [0.04725744, -0.00004397], [0.77263783, -0.00242939], [313.23810451, 428.48202785], [170.9542763, 0.40805281], [74.01692503, 0.04240589]] },
  { name: 'Neptune', color: '#5b7cff', size: 2.4, el: [[30.06992276, 0.00026291], [0.00859048, 0.00005105], [1.77004347, 0.00035372], [-55.12002969, 218.45945325], [44.96476227, -0.32241464], [131.78422574, -0.00508664]] },
];

// Heliocentric position in the J2000 ecliptic frame (AU), per the JPL formulae.
function helio(el, T) {
  const [a, e, I, L, wbar, Om] = el.map(([v0, rate]) => v0 + rate * T);
  const w = wbar - Om;
  let M = (L - wbar) % 360;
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

// Unit direction from Earth (approximated by the Earth-Moon barycenter) to a planet, equatorial frame.
function planetDir(el, T, emb) {
  const p = helio(el, T), g = [p[0] - emb[0], p[1] - emb[1], p[2] - emb[2]];
  const eq = [g[0], Math.cos(EPS) * g[1] - Math.sin(EPS) * g[2], Math.sin(EPS) * g[1] + Math.cos(EPS) * g[2]];
  const n = Math.hypot(eq[0], eq[1], eq[2]);
  return [eq[0] / n, eq[1] / n, eq[2] / n, n];
}

const toScene = (d) => new THREE.Vector3(d[0], d[2], -d[1]); // inertial (x, y, z) -> scene (x, z, -y)

function glowTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function labelSprite(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '600 26px sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(190,215,255,0.9)';
  g.fillText(text, 128, 40);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  s.scale.set(16, 4, 1);
  return s;
}

export function createSolarBackdrop() {
  const group = new THREE.Group();
  group.name = 'solar-backdrop';
  const jd0 = jdNow();

  // Sun (exaggerated glow, real direction)
  const sunTex = glowTexture([[0, 'rgba(255,255,235,1)'], [0.18, 'rgba(255,225,140,0.95)'], [0.5, 'rgba(255,150,40,0.35)'], [1, 'rgba(255,120,0,0)']]);
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sun.scale.set(46, 46, 1);
  group.add(sun);
  const sunLabel = labelSprite('Sun'); group.add(sunLabel);

  // Moon (true distance and true size), lit by the Sun direction
  const moonMat = new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: new THREE.Vector3(1, 0, 0) } },
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 sunDir; varying vec3 vN; void main(){ float d = max(dot(normalize(vN), normalize(sunDir)), 0.0); vec3 c = vec3(0.64, 0.63, 0.6) * (0.03 + 0.97 * d); gl_FragColor = vec4(c, 1.0); }',
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 32, 24), moonMat);
  group.add(moon);
  const moonLabel = labelSprite('Moon'); moonLabel.scale.set(5, 1.25, 1); group.add(moonLabel);

  // Planets
  const dotTex = glowTexture([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
  const bodies = PLANETS.map((p) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: p.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sprite.scale.set(p.size, p.size, 1);
    const label = labelSprite(p.name);
    group.add(sprite, label);
    return { ...p, sprite, label };
  });

  // Ecliptic: the plane the Sun and planets lie near
  const pts = [];
  for (let i = 0; i <= 360; i++) {
    const th = i * D2R;
    pts.push(toScene([Math.cos(th), Math.sin(th) * Math.cos(EPS), Math.sin(th) * Math.sin(EPS)]).multiplyScalar(DIST));
  }
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x3a5a88, transparent: true, opacity: 0.45 })));

  const sv = [0, 0, 0], mv = [0, 0, 0], up = new THREE.Vector3(0, 5, 0);
  function place(simSec) {
    const jd = jd0 + simSec / 86400, T = (jd - 2451545.0) / 36525;
    sunPos(jd, sv); moonPos(jd, mv);
    const sn = Math.hypot(sv[0], sv[1], sv[2]);
    const sdir = new THREE.Vector3(sv[0] / sn, sv[2] / sn, -sv[1] / sn);
    sun.position.copy(sdir).multiplyScalar(farness(1));
    sunLabel.position.copy(sun.position).add(new THREE.Vector3(0, 14, 0));
    moon.position.set(mv[0] / RE, mv[2] / RE, -mv[1] / RE);
        moonLabel.position.copy(moon.position).add(new THREE.Vector3(0, 1.0, 0));
    moonMat.uniforms.sunDir.value.copy(sdir);
    const emb = helio(EMB, T);
    for (const b of bodies) {
      const dir = planetDir(b.el, T, emb), far = farness(dir[3]);
      b.sprite.position.copy(toScene(dir)).multiplyScalar(far);
      b.sprite.scale.setScalar(far * 0.0026 * RADII[b.name] / dir[3]);
      b.label.material.opacity = 0.45;
      if (!b.named) { b.named = true; b.label.material.map = labelSprite(`${b.name} · ${dir[3].toFixed(1)} AU`).material.map; }
      b.label.scale.set(far / 9, far / 36, 1);
      b.label.position.copy(b.sprite.position).add(up.set(0, far / 34, 0));
    }
  }
  place(0);
  let last = 0;
  const unsub = useSim.subscribe((s) => {
    if (Math.abs(s.simTime - last) >= 300) { last = s.simTime; place(s.simTime); }
  });
  group.userData.dispose = unsub;
  return group;
}