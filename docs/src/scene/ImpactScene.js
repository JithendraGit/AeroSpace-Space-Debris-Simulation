import * as THREE from 'three';

// Scene units: 1 unit = 10 km. x = along the path, y = altitude, z = across the path.
const Y_ENTRY = 12, Y_BREAK = 7.8, X_ENTRY = -60, X_BREAK = -40;
const T_BREAK = 6, T_END = 15, NF = 36, NT = 2000;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mkRand = (seed) => { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,190,90,0.8)'); g.addColorStop(1, 'rgba(255,90,20,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class ImpactScene {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05080f);
    this.scene.fog = new THREE.Fog(0x05080f, 70, 280);
    this.cam = new THREE.PerspectiveCamera(45, 1, 0.1, 600);
    this.look = new THREE.Vector3();
    this.t = 0; this.phase = -1; this.telAcc = 0; this.ti = 0; this.model = null; this.burst = false;

    const grid = (size, div, color, opacity) => {
      const g = new THREE.GridHelper(size, div, color, color);
      g.material.transparent = true; g.material.opacity = opacity; return g;
    };
    this.scene.add(grid(400, 200, 0x1f3a5f, 0.5), grid(400, 40, 0x4fd8e8, 0.35)); // 1 big square = 100 km

    [[Y_ENTRY, 0x4fd8e8], [Y_BREAK, 0xffb627], [1.1, 0xff6b35]].forEach(([y, c]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(400, 60),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.y = y; this.scene.add(m);
    });

    this.body = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: 0xdde6f2 }));
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.drop = new THREE.Line(dg, new THREE.LineBasicMaterial({ color: 0x4fd8e8, transparent: true, opacity: 0.4 }));
    this.scene.add(this.body, this.glow, this.drop);

    this.tp = new Float32Array(NT * 3); this.tc = new Float32Array(NT * 3);
    this.tb = new Float32Array(NT); this.ts = new Float32Array(NT);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(this.tp, 3)); tg.setAttribute('color', new THREE.BufferAttribute(this.tc, 3));
    this.trail = new THREE.Points(tg, new THREE.PointsMaterial({ size: 0.3, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.trail.frustumCulled = false;

    this.fp3 = new Float32Array(NF * 3); this.fc3 = new Float32Array(NF * 3);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(this.fp3, 3)); fg.setAttribute('color', new THREE.BufferAttribute(this.fc3, 3));
    this.frag = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.5, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.frag.frustumCulled = false;

    this.dyn = new THREE.Group();
    this.scene.add(this.trail, this.frag, this.dyn);
  }

  start(model, onPhase, onTel) { this.model = model; this.onPhase = onPhase; this.onTel = onTel; this.restart(); }

  restart() {
    const m = this.model, rnd = mkRand(m.seed);
    this.t = 0; this.phase = -1; this.telAcc = 0; this.ti = 0; this.burst = false;
    this.tb.fill(-1e9); this.ts.fill(0); this.fc3.fill(0); this.dyn.clear();

    const Lu = m.len / 10, a = Lu / 2, b = Math.max(0.8, m.wid / 20); // width drawn wider so it is visible
    this.xc = X_BREAK + 25 + a; this.span = Math.max(55, Lu * 1.3);

    const flags = Array.from({ length: NF }, (_, i) => i < m.visSurvivors).sort(() => rnd() - 0.5);
    this.frags = flags.map((surv) => {
      const f = { surv, xl: X_BREAK + 25 + rnd() * Lu, zl: (rnd() * 2 - 1) * b * 0.9, dur: 4 + rnd() * 2.5, yBurn: 1.5 + rnd() * 5, dead: false, landT: null, ring: null };
      if (surv) {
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

  update(dt) {
    if (!this.model) return;
    this.t += dt;
    const t = this.t, rn = () => (Math.random() - 0.5);
    let alt, speed; const focus = new THREE.Vector3();

    if (t < T_BREAK) {
      const s = t / T_BREAK, x = lerp(X_ENTRY, X_BREAK, s), y = Y_ENTRY - (Y_ENTRY - Y_BREAK) * Math.pow(s, 1.4), heat = smooth(0.15, 0.95, s);
      this.body.visible = true; this.body.position.set(x, y, 0); this.body.rotation.x += dt * 2; this.body.rotation.y += dt * 1.3;
      this.glow.visible = true; this.glow.position.set(x, y, 0); this.glow.scale.setScalar(1.2 + 6 * heat); this.glow.material.opacity = 0.25 + 0.75 * heat;
      if (heat > 0.05) for (let k = 0; k < 2; k++) this.emit(x - 0.2 * Math.random(), y + rn() * 0.3, rn() * 0.3, heat);
      const d = this.drop.geometry.attributes.position.array; d[0] = x; d[1] = y; d[2] = 0; d[3] = x; d[4] = 0; d[5] = 0;
      this.drop.geometry.attributes.position.needsUpdate = true; this.drop.visible = true;
      alt = y * 10; speed = 7.8 - 0.5 * s; focus.set(x, y, 0);
    } else {
      const tf = t - T_BREAK;
      this.body.visible = false; this.drop.visible = false;
      const fl = 1 - Math.min(1, tf / 0.6);
      this.glow.visible = fl > 0; this.glow.position.set(X_BREAK, Y_BREAK, 0); this.glow.scale.setScalar(2 + 12 * fl); this.glow.material.opacity = Math.max(0, fl);
      if (!this.burst) { this.burst = true; for (let k = 0; k < 60; k++) this.emit(X_BREAK + rn() * 1.5, Y_BREAK + rn() * 1.5, rn() * 1.5, 1); }

      this.frags.forEach((f, i) => {
        let r = 0, g = 0, b = 0;
        if (!f.dead) {
          const tau = Math.min(1, tf / f.dur), ex = 1 - Math.pow(1 - tau, 1.6), y = Y_BREAK * Math.pow(1 - tau, 1.5);
          const x = lerp(X_BREAK, f.xl, ex), z = f.zl * ex;
          if (!f.surv && y < f.yBurn) {
            f.dead = true; for (let k = 0; k < 10; k++) this.emit(x + rn() * 0.6, y + rn() * 0.6, z + rn() * 0.6, 1);
          } else {
            this.fp3[i * 3] = x; this.fp3[i * 3 + 1] = y; this.fp3[i * 3 + 2] = z;
            const cool = f.surv ? 1 - 0.6 * smooth(0.75, 1, tau) : 1; r = cool; g = 0.55 * cool; b = 0.2 * cool;
            if (i % 2 === 0) this.emit(x, y, z, 0.8);
            if (tau >= 1 && f.surv && f.landT === null) f.landT = t;
          }
        }
        this.fc3[i * 3] = r; this.fc3[i * 3 + 1] = g; this.fc3[i * 3 + 2] = b;
        if (f.ring && f.landT !== null) { const age = t - f.landT; f.ring.scale.setScalar(1 + age * 5); f.ring.material.opacity = Math.max(0, 1 - age / 1.6); }
      });

      const tau = Math.min(1, tf / 5);
      alt = Y_BREAK * 10 * Math.pow(1 - tau, 1.5); speed = 7.3 * Math.pow(1 - tau, 3) + 0.1;
      const w = smooth(0, 6.5, tf); focus.set(lerp(X_BREAK, this.xc, w), Y_BREAK * (1 - w) * 0.6, 0);
    }

    for (let i = 0; i < NT; i++) {
      const f = Math.max(0, 1 - (t - this.tb[i]) / 1.4) * this.ts[i];
      this.tc[i * 3] = f; this.tc[i * 3 + 1] = f * 0.55; this.tc[i * 3 + 2] = f * 0.15;
    }
    ['position', 'color'].forEach((a) => { this.trail.geometry.attributes[a].needsUpdate = true; this.frag.geometry.attributes[a].needsUpdate = true; });

    const rv = smooth(T_END - 3, T_END - 0.5, t);
    this.fpLine.material.opacity = 0.95 * rv; this.fpFill.material.opacity = 0.2 * rv;

    const wide = smooth(T_END - 4, T_END, t);
    const f2 = focus.clone().lerp(new THREE.Vector3(this.xc, 0, 0), wide);
    const off = new THREE.Vector3(-6, 4, 18).lerp(new THREE.Vector3(-this.span * 0.15, this.span * 0.5, this.span * 0.8), wide);
    const desired = f2.clone().add(off); desired.x += Math.sin(t * 0.2) * this.span * 0.05 * wide;
    const k = 1 - Math.exp(-dt * 2.5);
    this.cam.position.lerp(desired, k); this.look.lerp(f2, k); this.cam.lookAt(this.look);

    const ph = t < 2 ? 0 : t < T_BREAK ? 1 : t < 7 ? 2 : t < T_END - 2.5 ? 3 : 4;
    if (ph !== this.phase) { this.phase = ph; this.onPhase && this.onPhase(ph); }
    this.telAcc += dt;
    if (this.telAcc > 0.1) { this.telAcc = 0; this.onTel && this.onTel({ alt: Math.max(0, Math.round(alt)), speed: Math.round(speed * 10) / 10 }); }
  }
}