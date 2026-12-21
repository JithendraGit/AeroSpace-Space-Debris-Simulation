import * as THREE from 'three';
import vertexShader from './shaders/reentryStreak.vert.glsl?raw';
import fragmentShader from './shaders/reentryStreak.frag.glsl?raw';

// Fading trail behind the selected debris object.
export function createTrail(max = 150) {
  const pos = new Float32Array(max * 3), al = new Float32Array(max);
  let n = 0;
  for (let i = 0; i < max; i++) al[i] = i / (max - 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('a', new THREE.BufferAttribute(al, 1));
  g.setDrawRange(0, 0);
  const line = new THREE.Line(g, new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  line.frustumCulled = false;
  line.reset = () => { n = 0; g.setDrawRange(0, 0); };
  line.push = (buf, id) => {
    if (n < max) n++; else pos.copyWithin(0, 3);
    pos.set([buf[id * 4], buf[id * 4 + 1], buf[id * 4 + 2]], (n - 1) * 3);
    g.attributes.position.needsUpdate = true;
    g.setDrawRange(0, n);
  };
  line.visible = false;
  return line;
}