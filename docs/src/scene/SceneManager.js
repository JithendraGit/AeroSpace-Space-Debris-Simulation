import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createComposer } from './postprocessing/ComposerSetup.js';
import { createEarth } from './EarthMesh.js';
import { addCinematics } from './CinematicFX.js';
import { addLobby } from './CinematicLobby.js';
import { createAxis } from './AxisOverlay.js';
import { createDebris } from './DebrisInstancedMesh.js';
import { createFootprint } from './HazardCorridor.js';
import { createStarfield } from './Starfield.js';
import { createTrail } from './OrbitTrails.js';
import { createBulgeOverlay } from './J2BulgeOverlay.js';
import { ImpactScene } from './ImpactScene.js';
import { createSolarBackdrop } from './SolarBackdrop.js';
import { SolarSystemScene } from './SolarSystemScene.js';
import { useSim } from '../state/simulationStore.js';

export class SceneManager {
  constructor(canvas, n, onPick) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(45, 1, 0.01, 400);
    this.cam.position.set(3.5, 1.2, 0);
    // Screen "up" = straight up from Earth's path around the Sun, so the spin axis (scene y) leans 23.4 degrees
    this.cam.up.set(0, Math.cos(23.44 * Math.PI / 180), Math.sin(23.44 * Math.PI / 180));
    this.ctl = new OrbitControls(this.cam, canvas);
    this.ctl.enableDamping = true; this.ctl.minDistance = 1.3;

    this.earth = createEarth(); this.debris = createDebris(n); this.foot = createFootprint();
    this.stars = createStarfield(); this.trail = createTrail(); this.bulge = createBulgeOverlay();
    this.sky = createSolarBackdrop();
    this.scene.add(this.stars, this.sky, this.earth, this.bulge, this.debris, this.foot, this.trail);
    this.scene.add(createAxis());
    this.comp = createComposer(this.r, this.scene, this.cam, { strength: 0.55, radius: 0.55, threshold: 0.9 });
    addLobby(this.r, this);

    this.impact = new ImpactScene();
    this.compImpact = createComposer(this.r, this.impact.scene, this.impact.cam, { strength: 0.55, radius: 0.45, threshold: 0.85 });

    this.solar = new SolarSystemScene();
    this.solarCtl = new OrbitControls(this.solar.cam, canvas);
    this.solarCtl.enableDamping = true; this.solarCtl.enabled = false;
    this.solarCtl.minDistance = 0.3; this.solarCtl.maxDistance = 400;
    this.compSolar = createComposer(this.r, this.solar.scene, this.solar.cam, { strength: 0.9, radius: 0.7, threshold: 0.55 });
    this.unsubView = useSim.subscribe((s, prev) => {
      if (s.view !== prev.view) this.setView(s.view);
      if (s.solarScale !== prev.solarScale) this.solar.setScale(s.solarScale);
      if (s.resetKey !== prev.resetKey) this.recover();
    });

    this.mode = 'orbit'; this.fly = null; this.last = performance.now();
    canvas.style.cursor = 'grab';

    // show any uncaught error on screen (and keep the app alive) instead of silently freezing
    this.onErr = (ev) => {
      const m = String((ev && (ev.message || ev.reason)) || '');
      if (m.includes('ResizeObserver')) return;
      this.showError((ev && (ev.error || ev.reason)) || m);
    };
    addEventListener('error', this.onErr);
    addEventListener('unhandledrejection', this.onErr);

    let down = [0, 0];
    canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    canvas.addEventListener('pointerup', (e) => {
      if (this.mode !== 'orbit') return;
      if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; // it was a drag, not a click
      onPick(this.pick(e.clientX, e.clientY));
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.mode !== 'orbit' || e.buttons) return;
      canvas.style.cursor = this.pick(e.clientX, e.clientY, 14) !== null ? 'pointer' : 'grab';
    });
    this.resize();
    addEventListener('resize', () => this.resize());
        // intro: start far away and fly in once the title card is on screen
    this.cam.position.set(7.4, 3.6, -3.2);
    this.introTimer = setTimeout(() => {
      if (this.mode !== 'orbit') return;
      this.flyView(new THREE.Vector3(1.69, 1.23, -2.93), new THREE.Vector3(0, 0, 0), 8000, () => { this.ctl.enabled = true; this.ctl.minDistance = 1.3; });
    }, 400);
  }

  showError(e) {
    const msg = String((e && (e.stack || e.message)) || e).slice(0, 800);
    console.error('[scene]', e);
    let box = document.getElementById('render-error');
    if (!box) {
      box = document.createElement('pre');
      box.id = 'render-error';
      box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;max-width:60vw;max-height:40vh;overflow:auto;margin:0;padding:10px;background:#300;color:#fdd;font:11px/1.4 monospace;border:1px solid #f66;border-radius:6px;white-space:pre-wrap;';
      box.onclick = () => box.remove();
      document.body.appendChild(box);
    }
    box.textContent = 'Error (click to dismiss):\n' + msg;
  }

  // Back to a safe, working Earth view.
  recover() {
    this.fly = null; this.mode = 'orbit';
    this.ctl.enabled = true; this.ctl.minDistance = 1.3; this.ctl.target.set(0, 0, 0);
    this.solarCtl.enabled = false;
    if (this.cam.position.length() < 1.6) this.cam.position.set(2.6, 1.2, 2.6);
    useSim.setState({ mode: 'orbit', view: 'earth', fade: false });
  }

  // Finds the debris dot nearest to the mouse on screen. Dots hidden behind Earth are skipped.
  pick(cx, cy, maxPx = 18) {
    const b = this.r.domElement.getBoundingClientRect();
    const mx = cx - b.left, my = cy - b.top;
    const arr = this.debris.geometry.attributes.position.array;
    const c = this.cam.position, v = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3();
    let best = -1, bestD = maxPx * maxPx;
    for (let i = 0, n = arr.length / 3; i < n; i++) {
      v.set(arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]);
      if (v.lengthSq() > 100) continue; // burned-up objects are parked far away
      d.subVectors(v, c);
      const t = -c.dot(d) / d.dot(d);
      if (t > 0 && t < 1 && q.copy(c).addScaledVector(d, t).lengthSq() < 1) continue; // behind Earth
      v.project(this.cam);
      if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * b.width, sy = (-v.y * 0.5 + 0.5) * b.height;
      const dd = (sx - mx) ** 2 + (sy - my) ** 2;
      if (dd < bestD) { bestD = dd; best = i; }
    }
    return best < 0 ? null : best;
  }

  resize() {
    const p = this.r.domElement.parentElement, w = p.clientWidth, h = p.clientHeight;
    this.r.setSize(w, h, false); this.comp.setSize(w, h); this.compImpact.setSize(w, h); this.compSolar.setSize(w, h);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    this.impact.cam.aspect = w / h; this.impact.cam.updateProjectionMatrix();
    this.solar.cam.aspect = w / h; this.solar.cam.updateProjectionMatrix();
  }

  // Smooth camera flight that curves around Earth, so it never passes through the planet.
  flyView(pos, target, ms, done) {
    if (this.mode === 'solar') useSim.getState().setView('earth');
    this.ctl.enabled = false; this.ctl.minDistance = 0.05;
    const p0 = this.cam.position.clone();
    this.fly = { t0: performance.now(), ms, d0: p0.clone().normalize(), d1: pos.clone().normalize(),
      r0: p0.length(), r1: pos.length(), g0: this.ctl.target.clone(), g1: target.clone(), done };
  }

  startImpact(model, onPhase, onTel) {
    try {
      if (!this.cinematic) { addCinematics(this.r, this.impact, this.compImpact); this.cinematic = true; }   // built on first use
      if (this.mode === 'solar') useSim.getState().setView('earth');
      this.impact.start(model, onPhase, onTel); this.mode = 'impact';
    } catch (e) {
      this.showError(e); this.recover();
    }
  }
  exitImpact() { this.mode = 'orbit'; }

  setView(v) {
    if (v === 'solar' && this.mode === 'orbit') {
      this.mode = 'solar'; this.ctl.enabled = false; this.solarCtl.enabled = true; this.r.domElement.style.cursor = 'grab';
    } else if (v === 'earth' && this.mode === 'solar') {
      this.mode = 'orbit'; this.ctl.enabled = true; this.solarCtl.enabled = false;
    }
  }

  follow() {
    const st = useSim.getState(), id = st.trackId;
    if (id == null || this.fly) {
      if (this.tracking && id == null) { this.tracking = false; this.ctl.minDistance = 1.3; }
      return;
    }
    if (st.selected !== id) { useSim.setState({ trackId: null }); return; } // another object was picked: stop tracking
    const arr = this.debris.geometry.attributes.position.array, k = id * 3;
    const px = arr[k], py = arr[k + 1], pz = arr[k + 2];
    if (px * px + py * py + pz * pz > 100) return;                           // parked far away = reentered
    this._tv = this._tv || new THREE.Vector3();
    const p = this._tv.set(px, py, pz);
    if (!this.tracking) { this.tracking = true; this.trackT = 0; this.ctl.minDistance = 0.3; }
    const old = this.ctl.target.clone();
    this.ctl.target.lerp(p, 0.18);
    this.cam.position.add(this.ctl.target.clone().sub(old));
    if (this.trackT < 1.5) {                                                  // settle to a close-up view first
      this.trackT += 1 / 60;
      const dir = this.cam.position.clone().sub(this.ctl.target), d = dir.length();
      this.cam.position.copy(this.ctl.target).add(dir.setLength(d + (2.2 - d) * 0.06));
    }
  }

  render() {
    try {
      const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      if (this.fly) {
        const f = this.fly, k = Math.min(1, (now - f.t0) / f.ms), e = k * k * (3 - 2 * k);
        const q = new THREE.Quaternion().setFromUnitVectors(f.d0, f.d1), qi = new THREE.Quaternion().slerp(q, e);
        this.cam.position.copy(f.d0.clone().applyQuaternion(qi).multiplyScalar(f.r0 + (f.r1 - f.r0) * e));
        this.ctl.target.lerpVectors(f.g0, f.g1, e);
        if (k >= 1) { this.fly = null; f.done && f.done(); }
      }
      if (this.mode === 'impact') { this.impact.update(dt); this.compImpact.render(); }
      else if (this.mode === 'solar') { this.solar.follow(this.solarCtl); this.solarCtl.update(); this.solar.update(dt); this.compSolar.render(); }
      else { this.follow(); this.ctl.update(); this.comp.render(); }
    } catch (e) {
      this.showError(e); this.recover();
    }
  }

  dispose() {
    removeEventListener('error', this.onErr); removeEventListener('unhandledrejection', this.onErr);
    this.sky.userData.dispose?.(); this.unsubView?.(); this.solar.dispose(); this.r.dispose();
  }
}
