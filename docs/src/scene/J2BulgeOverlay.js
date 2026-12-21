import * as THREE from 'three';

// Wireframe perfect sphere. With the J2 toggle on, the flattened Earth sits visibly inside it.
export function createBulgeOverlay() {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(1, 36, 24),
    new THREE.MeshBasicMaterial({ color: 0x4fd8e8, wireframe: true, transparent: true, opacity: 0.18 })
  );
  m.visible = false;
  return m;
}