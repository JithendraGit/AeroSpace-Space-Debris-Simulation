import * as THREE from 'three';

function label(text, color, y, z = 0) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const g = c.getContext('2d');
  g.font = '600 32px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, 256, 32);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  s.scale.set(1.2, 0.15, 1); s.position.set(0, y, z);
  return s;
}
const line = (to, material) => {
  const g = new THREE.BufferGeometry().setFromPoints([to.clone().negate(), to]);
  const l = new THREE.Line(g, material); l.computeLineDistances(); return l;
};

// Scene axes: y is Earth's spin axis. The dashed line is "straight up" from Earth's path around the Sun.
export function createAxis() {
  const eps = 23.44 * Math.PI / 180;
  const up = new THREE.Vector3(0, Math.cos(eps), Math.sin(eps)).multiplyScalar(1.5);
  const axis = new THREE.Group();
  axis.add(
    line(new THREE.Vector3(0, 1.5, 0), new THREE.LineBasicMaterial({ color: 0xffd166 })),
    line(up, new THREE.LineDashedMaterial({ color: 0x9fb8e8, dashSize: 0.05, gapSize: 0.04 })),
    label('North Pole (spin axis)', '#ffd166', 1.6), label('South Pole', '#ffd166', -1.6),
    label('23.4° tilt', '#9fb8e8', up.y - 0.08, up.z + 0.25),
  );
  return axis;
}
