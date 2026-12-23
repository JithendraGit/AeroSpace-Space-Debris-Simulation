import * as THREE from 'three';
import { useSim } from '../state/simulationStore.js';

// Scene units: 1 unit = 10 km. x = distance along the ground track (arc length), y = altitude, z = across the track.
// v5: cinematic chapters (slow motion + pause at key moments), blackbody heating colors, bow shock,
// curved textured Earth under the object's real position, atmosphere layers. All driven by the per-object model.
const BASE = import.meta.env.BASE_URL;
const R = 637.1;
const Y_ENTRY = 12, X_ENTRY = -60, X_BREAK = -40;
const NF = 36, NT = 3200, NS = 900;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mkRand = (seed) => { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const FALLBACK = [{ t: 0, h: 120, v: 7.8, flux: 1 }, { t: 60, h: 78, v: 7.4, flux: 5e5 }, { t: 120, h: 3, v: 0.4, flux: 1e4 }];
const rho = (h) => 1.225 * Math.exp(-h / 7.2);
const fmtRho = (r) => r.toExponential(0).replace('e', ' x 10^');
const ZOOM = { entry: 1, heating: 0.55, event: 0.6, fall: 1.15, ground: 1 };

const RAMP = [[0, 0x3a0a00], [0.25, 0xc2310a], [0.5, 0xff8a1f], [0.75, 0xffd27a], [1, 0xeaf4ff]].map(([t, c]) => [t, new THREE.Color(c)]);
function blackbody(h, out) {
  const x = clamp(h, 0, 1);
  for (let i = 1; i < RAMP.length; i++) {
    if (x <= RAMP[i][0]) { const a = RAMP[i - 1], b = RAMP[i]; return out.copy(a[1]).lerp(b[1], (x - a[0]) / (b[0] - a[0])); }
  }
  return out.copy(RAMP[RAMP.length - 1][1]);
}

const toWorld = (x, y, z, out = new THREE.Vector3()) => {
  const th = x / R, ph = z / R, r = R + y;
  return out.set(r * Math.sin(th) * Math.cos(ph), r * Math.cos(th) * Math.cos(ph) - R, r * Math.sin(ph));
};

const LAYERS = [
  { h0: 0, h1: 12, name: 'Troposphere', color: 0x3d8fe0, op: 0.2 },
  { h0: 12, h1: 50, name: 'Stratosphere', color: 0x5b6fe0, op: 0.15 },
  { h0: 50, h1: 85, name: 'Mesosphere', color: 0x8a5be0, op: 0.14 },
  { h0: 85, h1: 120, name: 'Thermosphere', color: 0xc06ae0, op: 0.1 },
];

function radialTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const glowTexture = () => radialTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.65)'], [1, 'rgba(255,255,255,0)']]);
function ringTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 7;
  x.beginPath(); x.arc(64, 64, 54, 0, Math.PI * 2); x.stroke();
  return new THREE.CanvasTexture(c);
}
function labelSprite(text, color = '#cfe2ff', scaleX = 18) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 96;
  const g = c.getContext('2d');
  g.font = '600 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.strokeStyle = 'rgba(2,6,14,0.85)'; g.strokeText(text, 320, 48);
  g.fillStyle = color; g.fillText(text, 320, 48);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }));
  s.scale.set(scaleX, (scaleX * 96) / 640, 1);
  return s;
}
function ribbon(x0, x1, h0, h1, z, color, opacity, n = 70) {
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n), a = toWorld(x, h0 / 10, z), b = toWorld(x, h1 / 10, z);
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
}
function arc(x0, x1, h, z, color, opacity, n = 90) {
  const pts = []; for (let i = 0; i <= n; i++) pts.push(toWorld(lerp(x0, x1, i / n), h / 10, z));
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
}

function buildBody(type, size, rnd) {
  const s = 0.25 + 0.45 * Math.log10(1 + size * 4);
  const group = new THREE.Group(), mats = [];
  const mk = (color, metal = 0.7, rough = 0.4, side = THREE.FrontSide) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive: 0x000000, emissiveIntensity: 0, side });
    mats.push(m); return m;
  };
  if (type === 'rocket body') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.28 * s, 2.0 * s, 20), mk(0xc4ccd8)); tube.rotation.z = Math.PI / 2;
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.24 * s, 0.55 * s, 18, 1, true), mk(0x7d8794, 0.8, 0.5, THREE.DoubleSide));
    bell.rotation.z = -Math.PI / 2; bell.position.x = -1.25 * s;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.29 * s, 0.29 * s, 0.18 * s, 20), mk(0xe8a35a, 0.5, 0.5));
    band.rotation.z = Math.PI / 2; band.position.x = 0.5 * s;
    group.add(tube, bell, band);
  } else if (type === 'payload') {
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.9 * s, 0.9 * s, 0.9 * s), mk(0xd2b25a, 0.6, 0.45));
    const panelMat = mk(0x274a9c, 0.3, 0.5);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.7 * s, 0.05 * s, 1.5 * s), panelMat); p1.position.z = 1.3 * s;
    const p2 = p1.clone(); p2.position.z = -1.3 * s;
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * s, 0.02 * s, 0.8 * s, 8), mk(0xcfd6e0)); ant.position.y = 0.8 * s;
    group.add(core, p1, p2, ant);
  } else {
    const geo = new THREE.IcosahedronGeometry(0.42 * s, 1), pos = geo.attributes.position, ph = rnd() * 10;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const f = 1 + 0.28 * Math.sin(9 * x + 5 * y + 7 * z + ph) + 0.12 * Math.sin(17 * y + 11 * z + ph * 2);
      pos.setXYZ(i, x * f, y * f * 0.8, z * f * 1.1);
    }
    geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, mk(0xa9b2bf, 0.6, 0.55)));
  }
  return { group, mats, s };
}

const SHELL_VS = 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }';
const SHELL_FS = 'varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(0.28, 0.55, 1.0), pow(f, 2.5) * 0.55); }';

export class ImpactScene {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x02050c);
    this.scene.fog = new THREE.Fog(0x0a1a33, 120, 1100);
    this.cam = new THREE.PerspectiveCamera(45, 1, 0.1, 3000);
    this.look = new THREE.Vector3(); this.tmp = new THREE.Color(); this.hot = new THREE.Color();
    this.t = 0; this.phase = -1; this.telAcc = 0; this.ti = 0; this.si = 0; this.model = null; this.burst = false; this.shake = 0;
    this.paused = false; this.chapters = []; this.chIdx = 0; this.zoom = 1; this.drift = 0; this.swirl = 0; this.lastKey = null;

    this.scene.add(new THREE.AmbientLight(0x8fa3c8, 1.1));
    const dl = new THREE.DirectionalLight(0xffffff, 2.2); dl.position.set(-30, 60, 40); this.scene.add(dl);

    this.earthMat = new THREE.MeshBasicMaterial({ color: 0x1d3f7a });
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(R, 160, 120), this.earthMat);
    this.earth.position.set(0, -R, 0);
    new THREE.TextureLoader().load(`${BASE}textures/earth_atmos_2048.jpg`, (t) => {
      if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8; this.earthMat.map = t; this.earthMat.color.set(0xd5deee); this.earthMat.needsUpdate = true;
    }, undefined, () => {});
    const shell = new THREE.Mesh(new THREE.SphereGeometry(R + 12, 96, 64),
      new THREE.ShaderMaterial({ vertexShader: SHELL_VS, fragmentShader: SHELL_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    shell.position.set(0, -R, 0);
    this.scene.add(this.earth, shell);

    const gp = [], seg = (x0, z0, x1, z1) => { const a = toWorld(x0, 0.03, z0), b = toWorld(x1, 0.03, z1); gp.push(a.x, a.y, a.z, b.x, b.y, b.z); };
    for (let x = -80; x <= 170; x += 10) for (let z = -60; z < 60; z += 5) seg(x, z, x, z + 5);
    for (let z = -60; z <= 60; z += 10) for (let x = -80; x < 170; x += 5) seg(x, z, x + 5, z);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    this.scene.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x4fd8e8, transparent: true, opacity: 0.25 })));
    this.scene.add(arc(-90, 170, 0.05, 0, 0x4fd8e8, 0.7));

    LAYERS.forEach((L) => {
      this.scene.add(ribbon(-90, 170, L.h0, L.h1, -8, L.color, L.op));
      const nm = labelSprite(L.name, '#bcd2ff', 15); nm.position.copy(toWorld(-82, ((L.h0 + L.h1) / 2) / 10, -8)); this.scene.add(nm);
    });
    [0, 12, 50, 85, 100, 120].forEach((h) => {
      this.scene.add(arc(-90, 170, h, -8, h === 100 ? 0xffffff : 0x8fb4ff, h === 100 ? 0.55 : 0.3));
      const lb = labelSprite(`${h} km  |  air ${fmtRho(rho(h))} kg/m3${h === 100 ? '  (Karman line)' : ''}`, '#9fb8e8', 19);
      lb.position.copy(toWorld(-70, h / 10 + 0.5, -8)); this.scene.add(lb);
    });
    this.arcEntry = arc(-90, 170, 120, 0, 0x4fd8e8, 0.55);
    this.arcBreak = arc(-90, 170, 78, 0, 0xffb627, 0.7);
    this.arcLow = arc(-90, 170, 11, 0, 0xff6b35, 0.55);
    this.scene.add(this.arcEntry, this.arcBreak, this.arcLow);

    const sp = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) sp.set([(Math.random() - 0.5) * 900, 60 + Math.random() * 300, -100 - Math.random() * 400], i * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xaabbdd, size: 0.9, fog: false })));

    this.bodyHolder = new THREE.Group(); this.scene.add(this.bodyHolder);
    const gt = glowTexture();
    const additive = (color, tex) => new THREE.SpriteMaterial({ map: tex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    this.glow = new THREE.Sprite(additive(0xff9a4a, gt));
    this.core = new THREE.Sprite(additive(0xfff1d6, gt));
    this.shock = new THREE.Sprite(additive(0xffd9a0, ringTexture())); this.shock.visible = false;
    const pg = new THREE.ConeGeometry(0.5, 1, 20, 1, true); pg.translate(0, 0.5, 0);
    this.plume = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0xff9a4a, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.plume.rotation.z = Math.PI / 2;
    this.bow = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xa8d4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.bow.rotation.z = -Math.PI / 2; this.bow.visible = false;
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.drop = new THREE.Line(dg, new THREE.LineBasicMaterial({ color: 0x4fd8e8, transparent: true, opacity: 0.4 }));
    this.scene.add(this.glow, this.core, this.shock, this.plume, this.bow, this.drop);

    this.tp = new Float32Array(NT * 3); this.tc = new Float32Array(NT * 3); this.tb = new Float32Array(NT); this.ts = new Float32Array(NT);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(this.tp, 3)); tg.setAttribute('color', new THREE.BufferAttribute(this.tc, 3));
    this.trail = new THREE.Points(tg, new THREE.PointsMaterial({ size: 0.3, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.trail.frustumCulled = false;

    this.spp = new Float32Array(NS * 3); this.spv = new Float32Array(NS * 3); this.spc = new Float32Array(NS * 3);
    this.spb = new Float32Array(NS * 3); this.spl = new Float32Array(NS); this.spd = new Float32Array(NS).fill(1);
    const spg = new THREE.BufferGeometry();
    spg.setAttribute('position', new THREE.BufferAttribute(this.spp, 3)); spg.setAttribute('color', new THREE.BufferAttribute(this.spc, 3));
    this.sparks = new THREE.Points(spg, new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.sparks.frustumCulled = false;

    this.dyn = new THREE.Group();
    this.scene.add(this.trail, this.sparks, this.dyn);

    this.unsub = useSim.subscribe((s, prev) => { if (s.impactResumeKey !== prev.impactResumeKey) this.resume(); });
  }

  resume() { this.paused = false; }

  orientEarth(lat, lon, headingDeg) {
    const up = new THREE.Vector3(0, 1, 0);
    const n0 = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
    const qA = new THREE.Quaternion().setFromUnitVectors(n0, up);
    const north = new THREE.Vector3(-Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon)).applyQuaternion(qA);
    north.y = 0; north.normalize();
    const east = new THREE.Vector3().crossVectors(north, up).normalize();
    const h = (headingDeg * Math.PI) / 180;
    const d = north.clone().multiplyScalar(Math.cos(h)).addScaledVector(east, Math.sin(h)).normalize();
    const qH = new THREE.Quaternion().setFromUnitVectors(d, new THREE.Vector3(1, 0, 0));
    this.earth.quaternion.copy(qH).multiply(qA);
  }

  start(model, onPhase, onTel) { this.model = model; this.onPhase = onPhase; this.onTel = onTel; this.restart(); }

  sample(tm) {
    const p = this.pts, n = p.length;
    if (tm <= p[0].t) return p[0];
    if (tm >= p[n - 1].t) return p[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p[mid].t <= tm) lo = mid; else hi = mid; }
    const a = p[lo], b = p[hi], u = (tm - a.t) / ((b.t - a.t) || 1);
    return { t: tm, h: lerp(a.h, b.h, u), v: lerp(a.v, b.v, u), flux: lerp(a.flux, b.flux, u) };
  }

  restart() {
    const m = this.model, rnd = mkRand(m.seed * 7919 + 13);
    this.t = 0; this.phase = -1; this.telAcc = 0; this.ti = 0; this.si = 0; this.burst = false; this.shake = 0;
    this.paused = false; this.chIdx = 0; this.zoom = 1; this.drift = 0; this.swirl = 0; this.lastKey = null;
    useSim.setState({ impactChapter: null, impactPaused: false });
    this.tb.fill(-1e9); this.ts.fill(0); this.tc.fill(0); this.spl.fill(0); this.spc.fill(0); this.dyn.clear();
    this.orientEarth(m.lat ?? 0.35, m.lon ?? 0.8, m.heading ?? 70);

    const pal = m.palette || {};
    this.pc = { core: new THREE.Color(pal.core || '#fff1d6'), mid: new THREE.Color(pal.mid || '#ffb457'), glow: new THREE.Color(pal.glow || '#ff7a2a') };
    this.inten = m.intensity ?? 0.5;
    this.trailLife = 0.9 + 1.6 * this.inten;
    this.massN = clamp((Math.log10(Math.max(m.mass, 0.01)) + 1) / 4, 0.1, 1);

    this.bodyHolder.clear();
    const built = buildBody(m.type || 'fragment', m.size, rnd);
    this.bodyObj = built.group; this.bodyMats = built.mats; this.bodyScale = built.s;
    this.bodyHolder.add(this.bodyObj);
    this.spin = m.type === 'rocket body' ? [1.6 + rnd(), 0.2 + 0.3 * rnd(), 0.15 + 0.3 * rnd()]
      : m.type === 'payload' ? [0.7 + 0.6 * rnd(), 1 + rnd(), 0.4 + 0.5 * rnd()]
      : [1 + 3 * rnd(), 0.5 + 2 * rnd(), 2 * rnd()];

    const P = (m.pieces && m.pieces.length) ? m.pieces
      : [{ m: m.mass, survives: m.nSurv > 0, dense: false, burnAlt: 50, along: 0, across: 0, keep: 0.1 }];
    this.pts = (m.entry && m.entry.pts && m.entry.pts.length > 2) ? m.entry.pts : FALLBACK;
    const hRaw = m.breakupAlt ?? (P[0].survives ? ((m.peak && m.peak.heatAlt) || 80) - 3 : (P[0].burnAlt ?? 60) + 3);
    this.hEv = clamp(hRaw, 30, 112);
    this.hasBreak = m.breakupAlt != null && P.length > 1;
    let tEv = this.pts[this.pts.length - 1].t;
    for (let i = 1; i < this.pts.length; i++) {
      if (this.pts[i].h <= this.hEv) {
        const a = this.pts[i - 1], b = this.pts[i];
        tEv = lerp(a.t, b.t, (a.h - this.hEv) / ((a.h - b.h) || 1)); break;
      }
    }
    this.tEv = Math.max(1, tEv); this.tGround = this.pts[this.pts.length - 1].t; this.yEv = this.hEv / 10;
    this.fluxMax = 1;
    for (const p of this.pts) if (p.t <= this.tEv) this.fluxMax = Math.max(this.fluxMax, p.flux);
    this.tBreak = clamp(4.5 + 3.5 * (this.tEv / (this.tEv + 400)), 4.5, 8.5);
    this.tEnd = this.tBreak + 9;
    this.shrinkFrom = Math.min(115, this.hEv + 28);
    this.endScale = this.hasBreak ? 0.92 : P[0].survives ? Math.max(0.35, Math.cbrt(P[0].keep || 0.1)) : 0.12;
    const ap = []; for (let i = 0; i <= 90; i++) ap.push(toWorld(lerp(-90, 170, i / 90), this.hEv / 10, 0));
    this.arcBreak.geometry.setFromPoints(ap);

    const Lu = m.len / 10, a = Lu / 2, b = Math.max(0.8, m.wid / 20);
    this.xc = X_BREAK + 25 + a; this.span = Math.max(55, Lu * 1.3);
    const nSurvAll = P.filter((p) => p.survives).length;
    const surv = P.filter((p) => p.survives).slice(0, 16), burn = P.filter((p) => !p.survives).slice(0, NF - Math.min(16, nSurvAll));
    const vis = [...surv, ...burn];
    const mmax = Math.max(...P.map((p) => p.m)), mmin = Math.min(...P.map((p) => p.m));
    const norm = (mm) => (mmax > mmin ? (Math.log(mm) - Math.log(mmin)) / (Math.log(mmax) - Math.log(mmin)) : 0.5);
    const octa = new THREE.OctahedronGeometry(1);
    const kgTxt = (x) => `${x.toLocaleString(undefined, { maximumSignificantDigits: 2 })} kg`;
    this.frags = vis.map((p, idx) => {
      const nrm = norm(p.m), along = 0.55 * (nrm - 0.5) + 0.45 * p.along;
      const r = clamp(0.07 + 0.09 * Math.cbrt(p.m), 0.07, 0.55);
      const mat = new THREE.MeshStandardMaterial({ color: p.dense ? 0x8f9aaa : 0xd9dee8, metalness: 0.6, roughness: 0.5, emissive: 0x000000, emissiveIntensity: 0 });
      const mesh = new THREE.Mesh(octa, mat); mesh.scale.setScalar(r); mesh.visible = false; this.dyn.add(mesh);
      const f = { p, surv: p.survives, xl: this.xc + along * Lu, zl: p.across * 1.8 * b, dur: 4.6 - 1.6 * nrm + rnd(), yBurn: (p.burnAlt ?? 0) / 10,
        dead: false, landT: null, ring: null, label: null, mesh, mat, r, nrm, spin: 1.5 + rnd() * 5 };
      if (p.survives) {
        const n = toWorld(f.xl, 0.05, f.zl), nrmV = new THREE.Vector3(n.x, n.y + R, n.z).normalize();
        f.ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.3, 48),
          new THREE.MeshBasicMaterial({ color: 0xffb627, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        f.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrmV); f.ring.position.copy(n); this.dyn.add(f.ring);
        if (idx < 5) {
          f.label = labelSprite(`${kgTxt(p.m * p.keep)} ${p.dense ? 'steel/titanium' : 'light'} reaches ground`, '#ffd9a0', 17);
          f.label.position.copy(toWorld(f.xl, 1.6 + idx * 0.1, f.zl)); f.label.material.opacity = 0; this.dyn.add(f.label);
        }
      }
      return f;
    });

    const fpts = [];
    for (let j = 0; j <= 128; j++) { const th = (j / 128) * Math.PI * 2; fpts.push(toWorld(this.xc + a * Math.cos(th), 0.06, b * Math.sin(th))); }
    this.fpLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(fpts), new THREE.LineBasicMaterial({ color: 0xffb627, transparent: true, opacity: 0 }));
    const fillPos = [], fillIdx = [];
    fillPos.push(...toWorld(this.xc, 0.05, 0).toArray());
    for (let j = 0; j <= 64; j++) { const th = (j / 64) * Math.PI * 2; fillPos.push(...toWorld(this.xc + a * Math.cos(th), 0.05, b * Math.sin(th)).toArray()); if (j > 0) fillIdx.push(0, j, j + 1); }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fillPos, 3)); fg.setIndex(fillIdx);
    this.fpFill = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xff6b35, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    this.fpLabel = labelSprite(`Footprint ${Math.round(m.len)} x ${Math.round(m.wid)} km`, '#ffd9a0', 19);
    this.fpLabel.position.copy(toWorld(this.xc, 3.2, 0)); this.fpLabel.material.opacity = 0;
    const evText = this.hasBreak ? `BREAKUP at ${this.hEv.toFixed(0)} km into ${P.length} pieces`
      : P[0].survives ? `HEAT STRIPS IT at ${this.hEv.toFixed(0)} km, part survives` : `BURN-UP at ${this.hEv.toFixed(0)} km`;
    this.evLabel = labelSprite(evText, '#ffd9a0', 24); this.evLabel.position.copy(toWorld(X_BREAK, this.yEv + 2.4, 0)); this.evLabel.material.opacity = 0;
    this.startLabel = labelSprite(`ENTRY 120 km  |  ${(this.pts[0].v).toFixed(1)} km/s`, '#9fe3ff', 20); this.startLabel.position.copy(toWorld(X_ENTRY, Y_ENTRY + 2.2, 0));
    this.dyn.add(this.fpLine, this.fpFill, this.fpLabel, this.evLabel, this.startLabel);

    // the five key moments where the animation slows down and pauses
    const sPk = m.peak && m.peak.heatT != null ? m.peak.heatT / this.tEv : 0.85;
    const chs = [{ t: 0.9, key: 'entry' }];
    chs.push({ t: clamp(this.tBreak * (sPk <= 1 ? sPk : 0.88), 0.45 * this.tBreak, 0.92 * this.tBreak), key: 'heating' });
    chs.push({ t: this.tBreak + 0.22, key: 'event' });
    if (this.frags.length > 1 || nSurvAll > 0) chs.push({ t: this.tBreak + 2.6, key: 'fall' });
    chs.push({ t: this.tEnd - 1.0, key: 'ground' });
    this.chapters = chs.sort((x, y) => x.t - y.t);

    this.cam.position.copy(toWorld(X_ENTRY - 6, Y_ENTRY + 4, 18)); this.look.copy(toWorld(X_ENTRY, Y_ENTRY, 0));
  }

  emit(v, k) {
    const i = this.ti++ % NT;
    this.tp[i * 3] = v.x; this.tp[i * 3 + 1] = v.y; this.tp[i * 3 + 2] = v.z; this.tb[i] = this.t; this.ts[i] = k;
  }
  spark(x, y, z, vx, vy, vz, life, col) {
    const i = this.si++ % NS, k = i * 3;
    this.spp[k] = x; this.spp[k + 1] = y; this.spp[k + 2] = z;
    this.spv[k] = vx; this.spv[k + 1] = vy; this.spv[k + 2] = vz;
    this.spb[k] = col.r; this.spb[k + 1] = col.g; this.spb[k + 2] = col.b;
    this.spl[i] = life; this.spd[i] = life;
  }
  burstSparks(p, n, speed, col, life) {
    for (let k = 0; k < n; k++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), sp = speed * (0.3 + Math.random());
      this.spark(p.x, p.y, p.z, sp * Math.sin(ph) * Math.cos(th), sp * Math.cos(ph), sp * Math.sin(ph) * Math.sin(th), life * (0.5 + Math.random()), col);
    }
  }

  update(dt) {
    if (!this.model) return;
    const st = useSim.getState(), usePause = !st.impactNoPause;
    let scale = st.impactSpeed || 1;
    const nextCh = this.chapters[this.chIdx];
    if (nextCh && usePause && !this.paused) scale *= lerp(1, 0.2, smooth(1.4, 0.05, nextCh.t - this.t)); // slow down before a key moment
    const sdt = this.paused ? 0 : dt * scale;
    this.t += sdt;
    if (nextCh && usePause && !this.paused && this.t >= nextCh.t) {
      this.t = nextCh.t; this.paused = true; this.lastKey = nextCh.key; this.chIdx++;
      useSim.setState({ impactChapter: nextCh.key, impactPaused: true });
    }
    if (this.paused && !usePause) { this.paused = false; useSim.setState({ impactChapter: null, impactPaused: false }); }
    if (!usePause) while (this.chapters[this.chIdx] && this.chapters[this.chIdx].t <= this.t) this.chIdx++;

    const t = this.t, tB = this.tBreak, tE = this.tEnd, pc = this.pc, rn = () => Math.random() - 0.5;
    let alt, speed; const focus = new THREE.Vector3();
    const dust = this.tmp.set(0x8a7d6c);

    if (t < tB) {
      const s = t / tB, pt = this.sample(s * this.tEv);
      const x = lerp(X_ENTRY, X_BREAK, s), y = pt.h / 10, sz = this.bodyScale;
      const heat = Math.pow(clamp(pt.flux / this.fluxMax, 0, 1), 0.6) * (0.5 + 0.5 * this.inten) * smooth(0, 0.12, s);
      const p = toWorld(x, y, 0);
      blackbody(0.12 + 0.88 * Math.min(1, heat * 1.15), this.hot); this.hot.lerp(pc.mid, 0.2);

      this.bodyHolder.visible = true; this.bodyHolder.position.copy(p);
      const prog = clamp((this.shrinkFrom - pt.h) / Math.max(1, this.shrinkFrom - this.hEv), 0, 1);
      this.bodyHolder.scale.setScalar(lerp(1, this.endScale, prog * prog * (3 - 2 * prog)));
      this.bodyObj.rotation.x += sdt * this.spin[0]; this.bodyObj.rotation.y += sdt * this.spin[1]; this.bodyObj.rotation.z += sdt * this.spin[2];
      for (const mt of this.bodyMats) { mt.emissive.copy(this.hot); mt.emissiveIntensity = heat * 1.9; }

      const gs = (1.2 + 7 * heat) * (0.7 + 0.5 * sz);
      this.glow.visible = true; this.glow.position.copy(p); this.glow.scale.setScalar(gs);
      this.glow.material.opacity = 0.2 + 0.8 * heat; this.glow.material.color.copy(pc.glow).lerp(this.hot, heat);
      this.core.visible = heat > 0.05; this.core.position.copy(p); this.core.scale.setScalar(gs * 0.45);
      this.core.material.opacity = heat; this.core.material.color.copy(pc.core).lerp(this.hot, 0.25);
      this.plume.visible = heat > 0.08; this.plume.position.set(p.x - 0.3 * sz, p.y, p.z);
      this.plume.scale.set(0.5 * sz * (0.6 + heat), 1.5 + 12 * heat * (0.6 + this.inten), 0.5 * sz * (0.6 + heat));
      this.plume.material.color.copy(this.hot); this.plume.material.opacity = 0.15 + 0.3 * heat;
      this.bow.visible = heat > 0.15; this.bow.position.set(p.x + 0.1 * sz, p.y, p.z);
      this.bow.scale.set(0.8 * sz * (0.8 + heat), 1.1 * sz * (0.8 + heat), 0.8 * sz * (0.8 + heat)); this.bow.material.opacity = 0.22 * heat;

      const nE = this.paused ? 0 : 1 + Math.round(4 * heat * (0.5 + this.inten)), q = new THREE.Vector3();
      for (let k = 0; k < nE; k++) {
        q.set(p.x - 0.25 * sz - Math.random() * 0.5 * sz * (1 + 3 * heat), p.y + rn() * 0.35 * sz, p.z + rn() * 0.35 * sz); this.emit(q, 0.4 + 0.6 * heat);
      }
      if (!this.paused && heat > 0.3) for (let k = 0; k < 1 + Math.round(2 * heat); k++) this.spark(p.x - 0.2, p.y + rn() * 0.2, p.z + rn() * 0.2, -2 - Math.random() * 3 * heat, rn() * 1.2, rn() * 1.2, 0.5 + Math.random() * 0.8, this.hot);

      const g0 = toWorld(x, 0, 0), d = this.drop.geometry.attributes.position.array;
      d[0] = p.x; d[1] = p.y; d[2] = p.z; d[3] = g0.x; d[4] = g0.y; d[5] = g0.z;
      this.drop.geometry.attributes.position.needsUpdate = true; this.drop.visible = true;
      this.startLabel.material.opacity = 1 - smooth(0.25, 0.5, s);
      alt = pt.h; speed = pt.v; focus.copy(p);
    } else {
      const tf = t - tB, big = 0.5 + 0.5 * this.massN, pe = toWorld(X_BREAK, this.yEv, 0).clone();
      this.bodyHolder.visible = false; this.drop.visible = false; this.plume.visible = false; this.bow.visible = false; this.startLabel.material.opacity = 0;
      const fl = 1 - Math.min(1, tf / 0.7);
      this.glow.visible = fl > 0; this.glow.position.copy(pe); this.glow.scale.setScalar((2 + 14 * fl) * big);
      this.glow.material.opacity = Math.max(0, fl); this.glow.material.color.copy(pc.mid);
      this.core.visible = fl > 0; this.core.position.copy(pe); this.core.scale.setScalar((1 + 7 * fl) * big);
      this.core.material.opacity = Math.max(0, fl); this.core.material.color.copy(pc.core);
      this.shock.visible = tf < 1.2; this.shock.position.copy(pe); this.shock.scale.setScalar((1 + tf * 20) * big);
      this.shock.material.opacity = Math.max(0, 1 - tf / 1.2);
      this.evLabel.material.opacity = smooth(0, 0.4, tf) * (1 - smooth(4, 6, tf));
      if (!this.burst) {
        this.burst = true; this.shake = 0.5 * big * (0.5 + this.inten);
        this.burstSparks(pe, this.hasBreak ? 130 : 45, 5 * big + 2, pc.mid, 1.6);
        const q = new THREE.Vector3();
        for (let k = 0; k < 60; k++) { q.set(pe.x + rn() * 1.5, pe.y + rn() * 1.5, pe.z + rn() * 1.5); this.emit(q, 1); }
      }

      this.frags.forEach((f, i) => {
        if (!f.dead) {
          const tau = Math.min(1, tf / f.dur), ex = 1 - Math.pow(1 - tau, 1.6), y = this.yEv * Math.pow(1 - tau, 1.5);
          const x = lerp(X_BREAK, f.xl, ex), z = f.zl * ex, w = toWorld(x, y, z).clone();
          if (!f.surv && y < f.yBurn) {
            f.dead = true; f.mesh.visible = false;
            this.burstSparks(w, 8 + Math.round(6 * Math.cbrt(f.p.m)), 1.8, pc.glow, 0.9);
            const q = new THREE.Vector3();
            for (let k = 0; k < 8; k++) { q.set(w.x + rn() * 0.6, w.y + rn() * 0.6, w.z + rn() * 0.6); this.emit(q, 1); }
          } else {
            f.mesh.visible = true; f.mesh.position.copy(w);
            f.mesh.rotation.x += sdt * f.spin; f.mesh.rotation.y += sdt * f.spin * 0.7;
            let heat = f.surv ? 0.9 * (1 - 0.75 * smooth(0.45, 1, tau)) : 1;
            if (f.landT !== null) heat = 0.225 * Math.max(0, 1 - (t - f.landT) / 5);
            blackbody(0.1 + 0.9 * heat, this.hot);
            f.mat.emissive.copy(this.hot); f.mat.emissiveIntensity = heat * 1.7;
            if (!this.paused && f.landT === null && (i % 2 === 0 || f.p.m > 5)) this.emit(w, 0.8);
            if (tau >= 1 && f.surv && f.landT === null) {
              f.landT = t; this.shake = Math.max(this.shake, 0.12 * (0.4 + f.nrm));
              this.burstSparks(toWorld(x, 0.15, z).clone(), 12 + Math.round(8 * f.nrm), 1.4, dust, 0.9);
            }
          }
        }
        if (f.ring && f.landT !== null) {
          const age = t - f.landT;
          f.ring.scale.setScalar(1 + age * (4 + 3 * f.nrm)); f.ring.material.opacity = Math.max(0, 1 - age / 1.6);
          if (f.label) f.label.material.opacity = smooth(0, 0.6, age);
        }
      });

      const tau = Math.min(1, tf / 5), ps = this.sample(this.tEv + (this.tGround - this.tEv) * tau);
      alt = this.hEv * Math.pow(1 - tau, 1.5); speed = Math.max(0.1, ps.v);
      const w = smooth(0, 6.5, tf); focus.copy(toWorld(lerp(X_BREAK, this.xc, w), this.yEv * (1 - w) * 0.6, 0));
    }

    const life = this.trailLife;
    for (let i = 0; i < NT; i++) {
      const f = Math.max(0, 1 - (t - this.tb[i]) / life) * this.ts[i];
      this.tmp.copy(pc.glow).lerp(pc.mid, Math.min(1, f * 1.4)).lerp(pc.core, Math.max(0, f - 0.65) * 2.2).multiplyScalar(f);
      this.tc[i * 3] = this.tmp.r; this.tc[i * 3 + 1] = this.tmp.g; this.tc[i * 3 + 2] = this.tmp.b;
    }
    for (let i = 0; i < NS; i++) {
      const k = i * 3;
      if (this.spl[i] > 0) {
        this.spl[i] -= sdt;
        this.spv[k + 1] -= 1.2 * sdt;
        const damp = 1 - 0.5 * sdt;
        this.spv[k] *= damp; this.spv[k + 1] *= damp; this.spv[k + 2] *= damp;
        this.spp[k] += this.spv[k] * sdt; this.spp[k + 1] += this.spv[k + 1] * sdt; this.spp[k + 2] += this.spv[k + 2] * sdt;
        const f = Math.max(0, this.spl[i] / this.spd[i]);
        this.spc[k] = this.spb[k] * f; this.spc[k + 1] = this.spb[k + 1] * f; this.spc[k + 2] = this.spb[k + 2] * f;
      } else if (this.spc[k] || this.spc[k + 1] || this.spc[k + 2]) { this.spc[k] = 0; this.spc[k + 1] = 0; this.spc[k + 2] = 0; }
    }
    ['position', 'color'].forEach((n) => { this.trail.geometry.attributes[n].needsUpdate = true; this.sparks.geometry.attributes[n].needsUpdate = true; });

    const rv = smooth(tE - 3, tE - 0.5, t);
    this.fpLine.material.opacity = 0.95 * rv; this.fpFill.material.opacity = 0.2 * rv; this.fpLabel.material.opacity = rv;

    // camera: closer at the key moments, slow drift while frozen
    const zk = this.paused ? this.lastKey : (nextCh ? nextCh.key : 'ground');
    this.zoom = lerp(this.zoom, ZOOM[zk] ?? 1, 1 - Math.exp(-dt * 1.6));
    this.drift += dt * 0.35; this.swirl = lerp(this.swirl, this.paused ? 1 : 0, 1 - Math.exp(-dt * 2));
    const wide = smooth(tE - 4, tE, t);
    const f2 = focus.clone().lerp(toWorld(this.xc, 0, 0), wide);
    const off = new THREE.Vector3(-6, 4, 18).multiplyScalar(this.zoom).lerp(new THREE.Vector3(-this.span * 0.15, this.span * 0.5, this.span * 0.8), wide);
    const desired = f2.clone().add(off); desired.x += Math.sin(t * 0.2) * this.span * 0.05 * wide;
    desired.x += Math.sin(this.drift) * 2.2 * this.swirl * this.zoom; desired.z += Math.cos(this.drift) * 1.4 * this.swirl * this.zoom; desired.y += Math.sin(this.drift * 0.7) * 0.8 * this.swirl;
    const k = 1 - Math.exp(-dt * 2.5);
    this.cam.position.lerp(desired, k); this.look.lerp(f2, k);
    if (this.shake > 0.002) { this.cam.position.x += rn() * this.shake; this.cam.position.y += rn() * this.shake; this.shake *= Math.exp(-dt * 3.5); }
    this.cam.lookAt(this.look);

    const ph = t < tB * 0.33 ? 0 : t < tB ? 1 : t < tB + 1 ? 2 : t < tE - 2.5 ? 3 : 4;
    if (ph !== this.phase) { this.phase = ph; this.onPhase && this.onPhase(ph); }
    this.telAcc += dt;
    if (this.telAcc > 0.1) { this.telAcc = 0; this.onTel && this.onTel({ alt: Math.max(0, Math.round(alt)), speed: Math.round(speed * 10) / 10 }); }
  }
}
