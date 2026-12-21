// Heliocentric "where is Earth" scene. Orbits and positions from JPL approximate elements.
import * as THREE from 'three';
import { useSim } from '../state/simulationStore.js';
import { jdNow } from '../engine/ephemeris.js';
import { PLANETS, EMB, helio, orbitPoints } from '../engine/planets.js';

const EARTH = { name: 'Earth', color: '#4fa8ff', size: 3.2, el: EMB };

function glow(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function ringTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(120,200,255,0.95)'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke();
  return new THREE.CanvasTexture(c);
}
function label(text, color = 'rgba(200,220,255,0.95)') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '600 26px sans-serif'; g.textAlign = 'center'; g.fillStyle = color; g.fillText(text, 128, 40);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, sizeAttenuation: false }));
  s.scale.set(0.2, 0.05, 1); s.center.set(0.5, -0.5);
  return s;
}

export class SolarSystemScene {
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.01, 3000);
    this.cam.position.set(0, 9, 12);
    this.scale = 'compressed';
    this.jd0 = jdNow(); this.T0 = (this.jd0 - 2451545.0) / 36525;
    this.lastSim = 0; this.t = 0;

    // stars
    const sp = new Float32Array(1800 * 3);
    for (let i = 0; i < 1800; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * 2 * Math.PI, s = Math.sqrt(1 - u * u);
      sp.set([900 * s * Math.cos(a), 900 * u, 900 * s * Math.sin(a)], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xaabbdd, size: 1.4, sizeAttenuation: false })));

    // Sun
    const sunTex = glow([[0, 'rgba(255,255,240,1)'], [0.18, 'rgba(255,225,140,0.95)'], [0.5, 'rgba(255,150,40,0.35)'], [1, 'rgba(255,120,0,0)']]);
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false }));
    this.sun.scale.set(0.22, 0.22, 1);
    const sunLabel = label('Sun'); sunLabel.position.set(0, 0, 0);
    this.scene.add(this.sun, sunLabel);

    // planets + Earth
    const dot = glow([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
    this.bodies = [...PLANETS, EARTH].map((p) => {
      const isE = p.name === 'Earth';
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: p.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false }));
      const px = 0.0085 * p.size; sprite.scale.set(px, px, 1);
      const lab = label(isE ? 'Earth (you are here)' : p.name, isE ? 'rgba(130,210,255,1)' : undefined);
      const line = new THREE.LineLoop(new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({ color: p.color, transparent: true, opacity: isE ? 0.9 : 0.4 }));
      this.scene.add(sprite, lab, line);
      return { ...p, isE, sprite, lab, line, pts: orbitPoints(p.el, this.T0) };
    });
    this.ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex(), transparent: true, depthWrite: false, sizeAttenuation: false }));
    this.ring.scale.set(0.05, 0.05, 1);
    this.scene.add(this.ring);

    this.setScale('compressed');
    this.unsub = useSim.subscribe((s) => {
      if (Math.abs(s.simTime - this.lastSim) >= 3600) this.place(s.simTime);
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
      b.sprite.position.copy(pos); b.lab.position.copy(pos);
      if (b.isE) this.ring.position.copy(pos);
    }
  }

  setScale(mode) {
    this.scale = mode;
    for (const b of this.bodies) b.line.geometry.setFromPoints(b.pts.map((p) => this.map(p)));
    this.cam.position.setLength(mode === 'true' ? 70 : 15);
    this.place(this.lastSim);
  }

  update(dt) {
    this.t += dt;
    const s = 0.05 + 0.015 * Math.sin(this.t * 3);
    this.ring.scale.set(s, s, 1);
  }

  dispose() { this.unsub?.(); }
}