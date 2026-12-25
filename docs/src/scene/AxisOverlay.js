import * as THREE from 'three';

let axis = null, on = true;
export const axisShown = () => on;
export function showAxis(v) { on = v; if (axis) axis.visible = v; }

function letter(text, y) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.font = `500 ${text.length > 1 ? 22 : 34}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#cfe2ff'; g.fillText(text, 32, 32);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.8, depthWrite: false }));
  s.scale.set(0.09, 0.09, 1); s.position.y = y;
  return s;
}

// Earth's spin axis through both poles, plus a faint dashed reference showing the 23.4 degree lean.
export function createAxis() {
  axis = new THREE.Group();
  const material = new THREE.LineBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.45 });
  [1, -1].forEach((dir) => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, dir, 0), new THREE.Vector3(0, dir * 1.24, 0)]);
    axis.add(new THREE.Line(g, material), letter(dir > 0 ? 'N' : 'S', dir * 1.3));
  });
  const eps = 23.44 * Math.PI / 180, up = new THREE.Vector3(0, Math.cos(eps), Math.sin(eps));
  const dashed = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([up.clone().multiplyScalar(1.02), up.clone().multiplyScalar(1.24)]),
    new THREE.LineDashedMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.35, dashSize: 0.035, gapSize: 0.025 }));
  dashed.computeLineDistances();
  const angle = letter('23.4°', 0);
  angle.scale.set(0.14, 0.14, 1); angle.position.copy(up).multiplyScalar(1.31);
  axis.add(dashed, angle);
  axis.visible = on;
  return axis;
}
