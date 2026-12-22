// Heliocentric "where is Earth" scene with 3D, lit planets and a granulated Sun.
// Orbits and positions: JPL approximate Keplerian elements. Planet textures are painted procedurally (illustrative).
import * as THREE from 'three';
import { useSim } from '../state/simulationStore.js';
import { jdNow } from '../engine/ephemeris.js';
import { PLANETS, EMB, helio, orbitPoints } from '../engine/planets.js';

const ZERO = new THREE.Vector3();
const BASE = import.meta.env.BASE_URL;
const EARTH = { name: 'Earth', color: '#4fa8ff', size: 3.2, el: EMB };
const SUN_R = 0.28;
const RADII = { Mercury: 0.035, Venus: 0.06, Earth: 0.065, Mars: 0.045, Jupiter: 0.16, Saturn: 0.135, Uranus: 0.09, Neptune: 0.088 };
const TILT = { Mercury: 0, Venus: 177, Earth: 23.4, Mars: 25.2, Jupiter: 3.1, Saturn: 26.7, Uranus: 97.8, Neptune: 28.3 };
const SPIN = { Mercury: 0.1, Venus: -0.05, Earth: 0.6, Mars: 0.55, Jupiter: 1.2, Saturn: 1.1, Uranus: 0.7, Neptune: 0.75 }; // visual only
const RIM = { Venus: [1, 0.85, 0.5, 0.45], Earth: [0.35, 0.6, 1, 1], Mars: [0.9, 0.5, 0.35, 0.15], Uranus: [0.5, 0.9, 1, 0.6], Neptune: [0.3, 0.5, 1, 0.7] };

const mkRand = (seed) => { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- procedural textures ----------
function makeNoise(seed) {
  const rnd = mkRand(seed), N = 256, vals = new Float32Array(N), perm = new Uint8Array(N * 2);
  for (let i = 0; i < N; i++) vals[i] = rnd();
  const p = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < N * 2; i++) perm[i] = p[i & 255];
  const h = (i, j) => vals[perm[(perm[i & 255] + j) & 255]];
  const f = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = f(x - xi), yf = f(y - yi);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}
function fbm(n, x, y, oct = 4) { let s = 0, a = 0.5, fr = 1; for (let i = 0; i < oct; i++) { s += a * n(x * fr, y * fr); fr *= 2; a *= 0.5; } return s; }
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function planetTexture(name) {
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H);
  const n = makeNoise(name.length * 977 + name.charCodeAt(0)), n2 = makeNoise(31 + name.charCodeAt(1));
  const per = (fn, u, v, S) => lerp(fn(u * S, v * S), fn((u - 1) * S, v * S), sm(0.75, 1, u)); // wraps at the seam
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H, lat = Math.abs(v - 0.5) * 2;
      const f1 = (S, o = 4) => { let s = 0, a = 0.5, fr = 1; for (let i = 0; i < o; i++) { s += a * per(n, u, v, S * fr); fr *= 2; a *= 0.5; } return s; };
      let col;
      if (name === 'Mercury') { const s = f1(8, 5), cr = f1(26, 3); const k = 0.3 + 0.55 * s + 0.2 * cr; col = [k, k * 0.97, k * 0.92]; }
      else if (name === 'Venus') { const w = f1(3, 3); const s = per(n2, u + 0.4 * w, v, 10); col = mix([0.78, 0.58, 0.28], [0.97, 0.88, 0.62], Math.min(1, s * 1.2)); }
      else if (name === 'Mars') {
        const s = f1(7, 5), d = f1(3, 3); col = mix([0.58, 0.25, 0.12], [0.84, 0.48, 0.27], s);
        if (d < 0.42) col = mix(col, [0.32, 0.15, 0.1], 0.6);
        col = mix(col, [0.95, 0.95, 0.97], sm(0.86, 0.95, lat));
      } else if (name === 'Jupiter' || name === 'Saturn') {
        const jup = name === 'Jupiter', t = f1(6, 4), band = Math.sin(v * Math.PI * (jup ? 13 : 10) + t * (jup ? 2.4 : 1.2));
        col = jup ? mix([0.62, 0.42, 0.27], [0.93, 0.85, 0.7], band * 0.5 + 0.5) : mix([0.74, 0.62, 0.42], [0.93, 0.84, 0.62], band * 0.5 + 0.5);
        if (jup) { const dd = ((u - 0.62) / 0.07) ** 2 + ((v - 0.63) / 0.035) ** 2; if (dd < 1) col = mix(col, [0.76, 0.3, 0.2], 1 - dd); }
      } else if (name === 'Uranus') { const b = Math.sin(v * Math.PI * 9) * 0.03; col = [0.6 + b, 0.85 + b, 0.9 + b]; }
      else if (name === 'Neptune') {
        const t = f1(5, 4), b = Math.sin(v * Math.PI * 8 + t * 1.5) * 0.08; col = mix([0.1, 0.22, 0.7], [0.2, 0.4, 0.9], 0.5 + b + (t - 0.5) * 0.4);
        const st = f1(12, 3); if (st > 0.66) col = mix(col, [0.85, 0.92, 1], (st - 0.66) * 2);
      } else { // Earth fallback (replaced by the real texture when it loads)
        const s = f1(5, 5); col = s > 0.52 ? mix([0.2, 0.45, 0.2], [0.55, 0.45, 0.28], (s - 0.52) * 3) : mix([0.04, 0.15, 0.45], [0.08, 0.3, 0.6], s);
        col = mix(col, [0.95, 0.97, 1], sm(0.88, 0.96, lat));
      }
      const k = (y * W + x) * 4;
      img.data[k] = Math.min(255, col[0] * 255); img.data[k + 1] = Math.min(255, col[1] * 255); img.data[k + 2] = Math.min(255, col[2] * 255); img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = THREE.RepeatWrapping; return tex;
}

function ringTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 8;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0);
  [[0, 'rgba(0,0,0,0)'], [0.08, 'rgba(210,190,150,0)'], [0.12, 'rgba(210,190,150,0.55)'], [0.3, 'rgba(235,215,170,0.9)'], [0.45, 'rgba(190,170,130,0.7)'],
    [0.5, 'rgba(0,0,0,0.06)'], [0.55, 'rgba(225,205,160,0.85)'], [0.8, 'rgba(200,180,140,0.6)'], [0.95, 'rgba(190,170,130,0.25)'], [1, 'rgba(0,0,0,0)']]
    .forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 256, 8);
  return new THREE.CanvasTexture(c);
}

function glow(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function label(text, color = 'rgba(200,220,255,0.95)') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '600 26px sans-serif'; g.textAlign = 'center'; g.fillStyle = color; g.fillText(text, 128, 40);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, sizeAttenuation: false }));
  s.scale.set(0.2, 0.05, 1); s.center.set(0.5, -0.8);
  return s;
}

// ---------- shaders ----------
const SUN_VS = 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const SUN_FS = `
  varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float time;
  float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
  void main(){
    vec3 p = normalize(vP) * 3.0;
    float g1 = fbm(p * 2.0 + vec3(0.0, time * 0.05, time * 0.03));
    float g2 = fbm(p * 7.0 - vec3(time * 0.08));
    float cells = smoothstep(0.35, 0.75, g1 * 0.7 + g2 * 0.5);
    vec3 dark = vec3(0.85, 0.28, 0.02), mid = vec3(1.0, 0.55, 0.08), hot = vec3(1.0, 0.92, 0.55);
    vec3 col = mix(dark, mid, cells); col = mix(col, hot, smoothstep(0.65, 0.95, g2));
    float mu = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
    col *= 0.45 + 0.55 * pow(mu, 0.6);
    gl_FragColor = vec4(col * 1.5, 1.0);
  }`;
const PL_VS = 'varying vec3 vW; varying vec3 vN; varying vec2 vUv; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const PL_FS = `
  uniform sampler2D map; uniform vec3 rim; uniform float rimK; varying vec3 vW; varying vec3 vN; varying vec2 vUv;
  void main(){
    vec3 N = normalize(vN), L = normalize(-vW), V = normalize(cameraPosition - vW);
    float d = max(dot(N, L), 0.0);
    vec3 col = texture2D(map, vUv).rgb * (0.05 + 1.15 * d);
    float f = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    col += rim * f * rimK * (0.2 + d);
    gl_FragColor = vec4(col, 1.0);
  }`;

export class SolarSystemScene {
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.005, 3000);
    this.cam.position.set(0, 9, 12);
    this.scale = 'compressed';
    this.jd0 = jdNow(); this.T0 = (this.jd0 - 2451545.0) / 36525;
    this.lastSim = 0; this.t = 0; this.focus = null; this.camGoal = null;

    const sp = new Float32Array(1800 * 3);
    for (let i = 0; i < 1800; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * 2 * Math.PI, s = Math.sqrt(1 - u * u);
      sp.set([900 * s * Math.cos(a), 900 * u, 900 * s * Math.sin(a)], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xaabbdd, size: 1.4, sizeAttenuation: false })));

    // Sun: granulated sphere plus a faint corona
    this.sunMat = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, vertexShader: SUN_VS, fragmentShader: SUN_FS });
    this.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), this.sunMat);
    this.corona = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow([[0, 'rgba(255,200,90,0.0)'], [0.32, 'rgba(255,190,80,0.55)'], [0.5, 'rgba(255,140,40,0.18)'], [1, 'rgba(255,120,0,0)']]),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    const sunLabel = label('Sun'); sunLabel.position.set(0, 0, 0);
    this.sunLabel = sunLabel;
    this.scene.add(this.sunMesh, this.corona, sunLabel);

    // planets and Earth: real 3D spheres, lit by the Sun at the origin
    const dot = glow([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
    this.bodies = [...PLANETS, EARTH].map((p) => {
      const isE = p.name === 'Earth', rim = RIM[p.name] || [0, 0, 0, 0];
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: planetTexture(p.name) }, rim: { value: new THREE.Vector3(rim[0], rim[1], rim[2]) }, rimK: { value: rim[3] } },
        vertexShader: PL_VS, fragmentShader: PL_FS,
      });
      const group = new THREE.Group(), tilt = new THREE.Group();
      tilt.rotation.z = (TILT[p.name] * Math.PI) / 180;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
      tilt.add(mesh); group.add(tilt);
      if (p.name === 'Saturn') {
        const rg = new THREE.RingGeometry(1.25, 2.3, 128), pos = rg.attributes.position, uv = rg.attributes.uv, v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); uv.setXY(i, (v.length() - 1.25) / (2.3 - 1.25), 0.5); }
        rg.rotateX(-Math.PI / 2);
        mesh.add(new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false })));
      }
      const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: p.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false }));
      const px = 0.0045 * p.size; marker.scale.set(px, px, 1);
      const lab = label(isE ? 'Earth (you are here)' : p.name, isE ? 'rgba(130,210,255,1)' : undefined);
      const line = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: p.color, transparent: true, opacity: isE ? 0.9 : 0.4 }));
      this.scene.add(group, marker, lab, line);
      if (isE) { // use the real Earth texture if it can be loaded from the correct base path
        new THREE.TextureLoader().load(`${BASE}textures/earth_atmos_2048.jpg`, (t) => { mat.uniforms.map.value = t; }, undefined, () => {});
      }
      return { ...p, isE, group, mesh, marker, lab, line, radius: RADII[p.name], pts: orbitPoints(p.el, this.T0) };
    });
    const rc = document.createElement('canvas'); rc.width = rc.height = 128;
    const rg2 = rc.getContext('2d'); rg2.strokeStyle = 'rgba(120,200,255,0.95)'; rg2.lineWidth = 6; rg2.beginPath(); rg2.arc(64, 64, 52, 0, Math.PI * 2); rg2.stroke();
    this.ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(rc), transparent: true, depthWrite: false, sizeAttenuation: false }));
    this.ring.scale.set(0.05, 0.05, 1);
    this.scene.add(this.ring);

    this.setScale('compressed');
    this.unsub = useSim.subscribe((s, prev) => {
      if (Math.abs(s.simTime - this.lastSim) >= 3600) this.place(s.simTime);
      if (s.solarFocus !== prev.solarFocus) this.setFocus(s.solarFocus);
    });
  }

  // ecliptic (x, y, z) AU -> scene (x, z, -y); optionally compress distances: |p| -> sqrt(|p|)
  map(p) {
    const v = new THREE.Vector3(p[0], p[2], -p[1]);
    if (this.scale === 'compressed') { const r = v.length(); if (r > 0) v.multiplyScalar(Math.pow(r, -0.5)); }
    return v;
  }

  place(simSec) {
    this.lastSim = simSec;
    const T = (this.jd0 + simSec / 86400 - 2451545.0) / 36525;
    for (const b of this.bodies) {
      const pos = this.map(helio(b.el, T));
      b.group.position.copy(pos); b.marker.position.copy(pos); b.lab.position.copy(pos);
      if (b.isE) this.ring.position.copy(pos);
    }
  }

  setScale(mode) {
    this.scale = mode;
    const k = mode === 'true' ? 0.18 : 1, sr = mode === 'true' ? 0.05 : SUN_R;
    this.sunMesh.scale.setScalar(sr); this.corona.scale.setScalar(sr * 5.2);
    for (const b of this.bodies) {
      b.mesh.scale.setScalar(b.radius * k);
      b.line.geometry.setFromPoints(b.pts.map((p) => this.map(p)));
    }
    this.cam.position.setLength(mode === 'true' ? 70 : 15);
    this.place(this.lastSim);
    this.camGoal = null;
  }

  radiusOf(name) {
    if (name === 'Sun') return this.sunMesh.scale.x;
    const b = this.bodies.find((x) => x.name === name);
    return b ? b.mesh.scale.x : 1;
  }

  setFocus(name) {
    this.focus = name;
    this.camGoal = name ? Math.max(0.1, this.radiusOf(name) * 7) : (this.scale === 'true' ? 70 : 15);
  }

  // glide the orbit controls to the focused body
  follow(ctl) {
    ctl.minDistance = 0.02;
    const b = this.focus && this.focus !== 'Sun' ? this.bodies.find((x) => x.name === this.focus) : null;
    ctl.target.lerp(b ? b.group.position : ZERO, 0.08);
    if (this.camGoal != null) {
      const dir = this.cam.position.clone().sub(ctl.target), d = dir.length();
      const nd = d + (this.camGoal - d) * 0.06;
      this.cam.position.copy(ctl.target).add(dir.setLength(nd));
      if (Math.abs(nd - this.camGoal) < 0.003 * this.camGoal) this.camGoal = null;
    }
  }

  update(dt) {
    this.t += dt;
    this.sunMat.uniforms.time.value = this.t;
    for (const b of this.bodies) b.mesh.rotation.y += dt * (SPIN[b.name] || 0.5);
    const s = 0.05 + 0.015 * Math.sin(this.t * 3);
    this.ring.scale.set(s, s, 1);
  }

  dispose() { this.unsub?.(); }
}
