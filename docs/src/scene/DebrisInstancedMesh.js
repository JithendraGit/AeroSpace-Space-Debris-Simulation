import * as THREE from 'three';
import vertexShader from './shaders/debrisGlow.vert.glsl?raw';
import fragmentShader from './shaders/debrisGlow.frag.glsl?raw';

export function createDebris(n) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('alt', new THREE.BufferAttribute(new Float32Array(n), 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false,
    uniforms: { sel: { value: -1 }, time: { value: 0 }, scale: { value: 1 } },
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    mat.uniforms.scale.value = (target ? target.height : renderer.domElement.height) / 900;   // same apparent size on any screen
    mat.uniforms.time.value = performance.now() / 1000;
  };
  pts.update = (buf) => {
    const p = g.attributes.position.array, a = g.attributes.alt.array;
    for (let i = 0; i < n; i++) {
      p[i * 3] = buf[i * 4]; p[i * 3 + 1] = buf[i * 4 + 1]; p[i * 3 + 2] = buf[i * 4 + 2]; a[i] = buf[i * 4 + 3];
    }
    g.attributes.position.needsUpdate = true; g.attributes.alt.needsUpdate = true;
  };
  return pts;
}