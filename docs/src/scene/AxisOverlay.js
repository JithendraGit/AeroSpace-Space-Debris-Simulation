import * as THREE from 'three';

let axis = null, on = false;
export const axisShown = () => on;
export function showAxis(v) { on = v; if (axis) axis.visible = v; }

function letter(text, y) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.font = '500 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#cfe2ff'; g.fillText(text, 32, 32);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.8, depthWrite: false }));
  s.scale.set(0.09, 0.09, 1); s.position.y = y;
  return s;
}

// Two short, faint pins at the poles. Hidden until the viewer asks for them.
export function createAxis() {
  axis = new THREE.Group();
  const material = new THREE.LineBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.45 });
  [1, -1].forEach((dir) => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, dir, 0), new THREE.Vector3(0, dir * 1.24, 0)]);
    axis.add(new THREE.Line(g, material), letter(dir > 0 ? 'N' : 'S', dir * 1.3));
  });
  axis.visible = on;
  return axis;
}
