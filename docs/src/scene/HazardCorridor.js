import * as THREE from 'three';
const ll = (lat, lon, r) =>
  new THREE.Vector3(r * Math.cos(lat) * Math.cos(lon), r * Math.sin(lat), -r * Math.cos(lat) * Math.sin(lon));

// Orange ring = patch of Earth the debris can see. Cyan line = ground track for the next 90 minutes.
export function createFootprint() {
  const group = new THREE.Group();
  const ring = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff6b35 }));
  const track = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x4fd8e8 }));
  group.add(ring, track);
  group.setRing = (lat, lon, ang) => {
    const c = ll(lat, lon, 1), ax = c.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), pts = [];
    for (let i = 0; i < 128; i++) {
      const d = ax.clone().applyAxisAngle(c, (i / 128) * Math.PI * 2);
      pts.push(c.clone().multiplyScalar(Math.cos(ang)).addScaledVector(d, Math.sin(ang)).multiplyScalar(1.003));
    }
    ring.geometry.setFromPoints(pts);
  };
  group.setTrack = (arr) => {
    const p = [];
    for (let i = 0; i < arr.length; i += 2) p.push(ll(arr[i], arr[i + 1], 1.004));
    track.geometry.setFromPoints(p);
  };
  group.visible = false;
  return group;
}