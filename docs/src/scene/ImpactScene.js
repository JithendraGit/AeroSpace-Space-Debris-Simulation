import * as THREE from 'three';

// Scene units: 1 unit = 10 km. x = along the path, y = altitude, z = across the path.
// v3: driven by the per-object model (entry profile, breakup altitude, pieces, palette, intensity).
const Y_ENTRY = 12, X_ENTRY = -60, X_BREAK = -40;
const T_BREAK = 6, T_END = 15, NF = 36, NT = 3200, NS = 900;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mkRand = (seed) => { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const FALLBACK = [{ t: 0, h: 120, v: 7.8, flux: 1 }, { t: 60, h: 78, v: 7.4, flux: 5e5 }, { t: 120, h: 3, v: 0.4, flux: 1e4 }];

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

// A different 3D body for each kind of object (schematic, not to scale).
function buildBody(type, size, rnd) {
  const s = 0.25 + 0.45 * Math.log10(1 + size * 4);
  const group = new THREE.Group(), mats = [];
  const mk = (color, metal = 0.7, rough = 0.4, side = THREE.FrontSide) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive: 0x000000, emissiveIntensity: 0, side });
    mats.push(m); return m;
  };
  if (type === 'rocket body') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.28 * s, 2.0 * s, 20), mk(0xc4ccd8));
    tube.rotation.z = Math.PI / 2;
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

export class ImpactScene {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05080f);
    this.scene.fog = new THREE.Fog(0x05080f, 70, 280);
    this.cam = new THREE.PerspectiveCamera(45, 1, 0.1, 600);
    this.look = new THREE.Vector3();
    this.t = 0; this.phase = -1; this.telAcc = 0; this.ti = 0; this.si = 0; this.model = null; this.burst = false; this.shake = 0;
    this.tmp = new THREE.Color();

    this.scene.add(new THREE.AmbientLight(0x8fa3c8, 1.1));
    const dl = new THREE.DirectionalLight(0xffffff, 2.2); dl.position.set(-30, 60, 40); this.scene.add(dl);

    const grid = (size, div, color, opacity) => {
      const g = new THREE.GridHelper(size, div, color, color);
      g.material.transparent = true; g.material.opacity = opacity; return g;
    };
    this.scene.add(grid(400, 200, 0x1f3a5f, 0.5), grid(400, 40, 0x4fd8e8, 0.35)); // 1 big square = 100 km

    this.planes = [[Y_ENTRY, 0x4fd8e8], [7.8, 0xffb627], [1.1, 0xff6b35]].map(([y, c]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(400, 60),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.y = y; this.scene.add(m); return m;
    });

    // a few stars behind the path
    const sp = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) sp.set([(Math.random() - 0.5) * 600, 10 + Math.random() * 110, -60 - Math.random() * 190], i * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xaabbdd, size: 0.5, fog: false })));

    this.bodyHolder = new THREE.Group(); this.scene.add(this.bodyHolder);
    const gt = glowTexture();
    const additive = (color, tex) => new THREE.SpriteMaterial({ map: tex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    this.glow = new THREE.Sprite(additive(0xff9a4a, gt));
    this.core = new THREE.Sprite(additive(0xfff1d6, gt));
    this.shock = new THREE.Sprite(additive(0xffd9a0, ringTexture())); this.shock.visible = false;
    const pg = new THREE.ConeGeometry(0.5, 1, 20, 1, true); pg.translate(0, 0.5, 0); // base at origin, tip along +y
    this.plume = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0xff9a4a, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.plume.rotation.z = Math.PI / 2; // tip points backward (-x)
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.drop = new THREE.Line(dg, new THREE.LineBasicMaterial({ color: 0x4fd8e8, transparent: true, opacity: 0.4 }));
    this.scene.add(this.glow, this.core, this.shock, this.plume, this.drop);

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
    this.tb.fill(-1e9); this.ts.fill(0); this.tc.fill(0); this.spl.fill(0); this.spc.fill(0); this.dyn.clear();

    const pal = m.palette || {};
    this.pc = { core: new THREE.Color(pal.core || '#fff1d6'), mid: new THREE.Color(pal.mid || '#ffb457'), glow: new THREE.Color(pal.glow || '#ff7a2a') };
    this.inten = m.intensity ?? 0.5;
    this.trailLife = 0.9 + 1.6 * this.inten;
    this.massN = clamp((Math.log10(Math.max(m.mass, 0.01)) + 1) / 4, 0.1, 1);

    // body
    this.bodyHolder.clear();
    const built = buildBody(m.type || 'fragment', m.size, rnd);
    this.bodyObj = built.group; this.bodyMats = built.mats; this.bodyScale = built.s;
    this.bodyHolder.add(this.bodyObj);
    this.spin = m.type === 'rocket body' ? [1.6 + rnd(), 0.2 + 0.3 * rnd(), 0.15 + 0.3 * rnd()]
      : m.type === 'payload' ? [0.7 + 0.6 * rnd(), 1 + rnd(), 0.4 + 0.5 * rnd()]
      : [1 + 3 * rnd(), 0.5 + 2 * rnd(), 2 * rnd()];

    // entry profile from the model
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
    this.planes[1].position.y = this.yEv;

    // footprint + fragments
    const Lu = m.len / 10, a = Lu / 2, b = Math.max(0.8, m.wid / 20);
    this.xc = X_BREAK + 25 + a; this.span = Math.max(55, Lu * 1.3);
    const surv = P.filter((p) => p.survives).slice(0, 16), burn = P.filter((p) => !p.survives).slice(0, NF - Math.min(16, P.filter((p) => p.survives).length));
    const vis = [...surv, ...burn];
    const mmax = Math.max(...P.map((p) => p.m)), mmin = Math.min(...P.map((p) => p.m));
    const norm = (mm) => (mmax > mmin ? (Math.log(mm) - Math.log(mmin)) / (Math.log(mmax) - Math.log(mmin)) : 0.5);
    const octa = new THREE.OctahedronGeometry(1);
    this.frags = vis.map((p) => {
      const nrm = norm(p.m), along = 0.55 * (nrm - 0.5) + 0.45 * p.along;
      const r = clamp(0.07 + 0.09 * Math.cbrt(p.m), 0.07, 0.55);
      const mat = new THREE.MeshStandardMaterial({ color: p.dense ? 0x8f9aaa : 0xd9dee8, metalness: 0.6, roughness: 0.5, emissive: 0x000000, emissiveIntensity: 0 });
      const mesh = new THREE.Mesh(octa, mat); mesh.scale.setScalar(r); mesh.visible = false; this.dyn.add(mesh);
      const f = { p, surv: p.survives, xl: this.xc + along * Lu, zl: p.across * 1.8 * b, dur: 4.6 - 1.6 * nrm + rnd(), yBurn: (p.burnAlt ?? 0) / 10,
        dead: false, landT: null, ring: null, mesh, mat, r, nrm, spin: 1.5 + rnd() * 5 };
      if (p.survives) {
        f.ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.3, 48),
          new THREE.MeshBasicMaterial({ color: 0xffb627, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        f.ring.rotation.x = -Math.PI / 2; f.ring.position.set(f.xl, 0.05, f.zl); this.dyn.add(f.ring);
      }
      return f;
    });

    const pts = [];
    for (let j = 0; j <= 128; j++) { const th = (j / 128) * Math.PI * 2; pts.push(new THREE.Vector3(this.xc + a * Math.cos(th), 0.04, b * Math.sin(th))); }
    this.fpLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffb627, transparent: true, opacity: 0 }));
    this.fpFill = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: 0xff6b35, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    this.fpFill.rotation.x = -Math.PI / 2; this.fpFill.position.set(this.xc, 0.03, 0); this.fpFill.scale.set(a, b, 1);
    this.dyn.add(this.fpLine, this.fpFill);

    this.cam.position.set(X_ENTRY - 6, Y_ENTRY + 4, 18); this.look.set(X_ENTRY, Y_ENTRY, 0);
  }

  emit(x, y, z, k) {
    const i = this.ti++ % NT;
    this.tp[i * 3] = x; this.tp[i * 3 + 1] = y; this.tp[i * 3 + 2] = z; this.tb[i] = this.t; this.ts[i] = k;
  }

  spark(x, y, z, vx, vy, vz, life, col) {
    const i = this.si++ % NS, k = i * 3;
    this.spp[k] = x; this.spp[k + 1] = y; this.spp[k + 2] = z;
    this.spv[k] = vx; this.spv[k + 1] = vy; this.spv[k + 2] = vz;
    this.spb[k] = col.r; this.spb[k + 1] = col.g; this.spb[k + 2] = col.b;
    this.spl[i] = life; this.spd[i] = life;
  }

  burstSparks(x, y, z, n, speed, col, life) {
    for (let k = 0; k < n; k++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), sp = speed * (0.3 + Math.random());
      this.spark(x, y, z, sp * Math.sin(ph) * Math.cos(th), sp * Math.cos(ph), sp * Math.sin(ph) * Math.sin(th), life * (0.5 + Math.random()), col);
    }
  }

  update(dt) {
    if (!this.model) return;
    this.t += dt;
    const t = this.t, m = this.model, pc = this.pc, rn = () => Math.random() - 0.5;
    let alt, speed; const focus = new THREE.Vector3();
    const dust = this.tmp.set(0x8a7d6c);

    if (t < T_BREAK) {
      const s = t / T_BREAK, pt = this.sample(s * this.tEv);
      const x = lerp(X_ENTRY, X_BREAK, s), y = pt.h / 10, sz = this.bodyScale;
      const heat = Math.pow(clamp(pt.flux / this.fluxMax, 0, 1), 0.6) * (0.5 + 0.5 * this.inten) * smooth(0, 0.12, s);

      this.bodyHolder.visible = true; this.bodyHolder.position.set(x, y, 0);
      this.bodyObj.rotation.x += dt * this.spin[0]; this.bodyObj.rotation.y += dt * this.spin[1]; this.bodyObj.rotation.z += dt * this.spin[2];
      for (const mt of this.bodyMats) { mt.emissive.copy(pc.mid); mt.emissiveIntensity = heat * 1.7; }

      const gs = (1.2 + 7 * heat) * (0.7 + 0.5 * sz);
      this.glow.visible = true; this.glow.position.set(x, y, 0); this.glow.scale.setScalar(gs);
      this.glow.material.opacity = 0.2 + 0.8 * heat; this.glow.material.color.copy(pc.glow).lerp(pc.mid, heat);
      this.core.visible = heat > 0.05; this.core.position.set(x, y, 0); this.core.scale.setScalar(gs * 0.45);
      this.core.material.opacity = heat; this.core.material.color.copy(pc.core);
      this.plume.visible = heat > 0.08; this.plume.position.set(x - 0.3 * sz, y, 0);
      this.plume.scale.set(0.5 * sz * (0.6 + heat), 1.5 + 12 * heat * (0.6 + this.inten), 0.5 * sz * (0.6 + heat));
      this.plume.material.color.copy(pc.mid); this.plume.material.opacity = 0.15 + 0.3 * heat;

      const nE = 1 + Math.round(4 * heat * (0.5 + this.inten));
      for (let k = 0; k < nE; k++) this.emit(x - 0.25 * sz - Math.random() * 0.5 * sz * (1 + 3 * heat), y + rn() * 0.35 * sz, rn() * 0.35 * sz, 0.4 + 0.6 * heat);
      if (heat > 0.3) for (let k = 0; k < 1 + Math.round(2 * heat); k++) this.spark(x - 0.2, y + rn() * 0.2, rn() * 0.2, -2 - Math.random() * 3 * heat, rn() * 1.2, rn() * 1.2, 0.5 + Math.random() * 0.8, pc.mid);

      const d = this.drop.geometry.attributes.position.array; d[0] = x; d[1] = y; d[2] = 0; d[3] = x; d[4] = 0; d[5] = 0;
      this.drop.geometry.attributes.position.needsUpdate = true; this.drop.visible = true;
      alt = pt.h; speed = pt.v; focus.set(x, y, 0);
    } else {
      const tf = t - T_BREAK, big = 0.5 + 0.5 * this.massN;
      this.bodyHolder.visible = false; this.drop.visible = false; this.plume.visible = false;
      const fl = 1 - Math.min(1, tf / 0.7);
      this.glow.visible = fl > 0; this.glow.position.set(X_BREAK, this.yEv, 0); this.glow.scale.setScalar((2 + 14 * fl) * big);
      this.glow.material.opacity = Math.max(0, fl); this.glow.material.color.copy(pc.mid);
      this.core.visible = fl > 0; this.core.position.set(X_BREAK, this.yEv, 0); this.core.scale.setScalar((1 + 7 * fl) * big);
      this.core.material.opacity = Math.max(0, fl); this.core.material.color.copy(pc.core);
      this.shock.visible = tf < 1.2; this.shock.position.set(X_BREAK, this.yEv, 0); this.shock.scale.setScalar((1 + tf * 20) * big);
      this.shock.material.opacity = Math.max(0, 1 - tf / 1.2);
      if (!this.burst) {
        this.burst = true; this.shake = 0.5 * big * (0.5 + this.inten);
        this.burstSparks(X_BREAK, this.yEv, 0, this.hasBreak ? 130 : 45, 5 * big + 2, pc.mid, 1.6);
        for (let k = 0; k < 60; k++) this.emit(X_BREAK + rn() * 1.5, this.yEv + rn() * 1.5, rn() * 1.5, 1);
      }

      this.frags.forEach((f, i) => {
        if (!f.dead) {
          const tau = Math.min(1, tf / f.dur), ex = 1 - Math.pow(1 - tau, 1.6), y = this.yEv * Math.pow(1 - tau, 1.5);
          const x = lerp(X_BREAK, f.xl, ex), z = f.zl * ex;
          if (!f.surv && y < f.yBurn) {
            f.dead = true; f.mesh.visible = false;
            this.burstSparks(x, y, z, 8 + Math.round(6 * Math.cbrt(f.p.m)), 1.8, pc.glow, 0.9);
            for (let k = 0; k < 8; k++) this.emit(x + rn() * 0.6, y + rn() * 0.6, z + rn() * 0.6, 1);
          } else {
            f.mesh.visible = true; f.mesh.position.set(x, y, z);
            f.mesh.rotation.x += dt * f.spin; f.mesh.rotation.y += dt * f.spin * 0.7;
            let heat = f.surv ? 0.9 * (1 - 0.75 * smooth(0.45, 1, tau)) : 1;
            if (f.landT !== null) heat = 0.225 * Math.max(0, 1 - (t - f.landT) / 5);
            f.mat.emissive.copy(pc.mid); f.mat.emissiveIntensity = heat * 1.6;
            if (f.landT === null && (i % 2 === 0 || f.p.m > 5)) this.emit(x, y, z, 0.8);
            if (tau >= 1 && f.surv && f.landT === null) {
              f.landT = t; this.shake = Math.max(this.shake, 0.12 * (0.4 + f.nrm));
              this.burstSparks(x, 0.15, z, 12 + Math.round(8 * f.nrm), 1.4, dust, 0.9);
            }
          }
        }
        if (f.ring && f.landT !== null) {
          const age = t - f.landT;
          f.ring.scale.setScalar(1 + age * (4 + 3 * f.nrm)); f.ring.material.opacity = Math.max(0, 1 - age / 1.6);
        }
      });

      const tau = Math.min(1, tf / 5), ps = this.sample(this.tEv + (this.tGround - this.tEv) * tau);
      alt = this.hEv * Math.pow(1 - tau, 1.5); speed = Math.max(0.1, ps.v);
      const w = smooth(0, 6.5, tf); focus.set(lerp(X_BREAK, this.xc, w), this.yEv * (1 - w) * 0.6, 0);
    }

    // trail and sparks
    const life = this.trailLife;
    for (let i = 0; i < NT; i++) {
      const f = Math.max(0, 1 - (t - this.tb[i]) / life) * this.ts[i];
      this.tmp.copy(pc.glow).lerp(pc.mid, Math.min(1, f * 1.4)).lerp(pc.core, Math.max(0, f - 0.65) * 2.2).multiplyScalar(f);
      this.tc[i * 3] = this.tmp.r; this.tc[i * 3 + 1] = this.tmp.g; this.tc[i * 3 + 2] = this.tmp.b;
    }
    for (let i = 0; i < NS; i++) {
      const k = i * 3;
      if (this.spl[i] > 0) {
        this.spl[i] -= dt;
        this.spv[k + 1] -= 1.2 * dt;
        const damp = 1 - 0.5 * dt;
        this.spv[k] *= damp; this.spv[k + 1] *= damp; this.spv[k + 2] *= damp;
        this.spp[k] += this.spv[k] * dt; this.spp[k + 1] = Math.max(0, this.spp[k + 1] + this.spv[k + 1] * dt); this.spp[k + 2] += this.spv[k + 2] * dt;
        const f = Math.max(0, this.spl[i] / this.spd[i]);
        this.spc[k] = this.spb[k] * f; this.spc[k + 1] = this.spb[k + 1] * f; this.spc[k + 2] = this.spb[k + 2] * f;
      } else { this.spc[k] = 0; this.spc[k + 1] = 0; this.spc[k + 2] = 0; }
    }
    ['position', 'color'].forEach((n) => { this.trail.geometry.attributes[n].needsUpdate = true; this.sparks.geometry.attributes[n].needsUpdate = true; });

    const rv = smooth(T_END - 3, T_END - 0.5, t);
    this.fpLine.material.opacity = 0.95 * rv; this.fpFill.material.opacity = 0.2 * rv;

    // camera
    const wide = smooth(T_END - 4, T_END, t);
    const f2 = focus.clone().lerp(new THREE.Vector3(this.xc, 0, 0), wide);
    const off = new THREE.Vector3(-6, 4, 18).lerp(new THREE.Vector3(-this.span * 0.15, this.span * 0.5, this.span * 0.8), wide);
    const desired = f2.clone().add(off); desired.x += Math.sin(t * 0.2) * this.span * 0.05 * wide;
    const k = 1 - Math.exp(-dt * 2.5);
    this.cam.position.lerp(desired, k); this.look.lerp(f2, k);
    if (this.shake > 0.002) { this.cam.position.x += rn() * this.shake; this.cam.position.y += rn() * this.shake; this.shake *= Math.exp(-dt * 3.5); }
    this.cam.lookAt(this.look);

    const ph = t < 2 ? 0 : t < T_BREAK ? 1 : t < 7 ? 2 : t < T_END - 2.5 ? 3 : 4;
    if (ph !== this.phase) { this.phase = ph; this.onPhase && this.onPhase(ph); }
    this.telAcc += dt;
    if (this.telAcc > 0.1) { this.telAcc = 0; this.onTel && this.onTel({ alt: Math.max(0, Math.round(alt)), speed: Math.round(speed * 10) / 10 }); }
  }
}
