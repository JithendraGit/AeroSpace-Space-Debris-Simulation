import * as THREE from 'three';
import vertexShader from './shaders/earth.vert.glsl?raw';
import fragmentShader from './shaders/earth.frag.glsl?raw';

export const SUN = new THREE.Vector3(1, 0.3, 0.5).normalize();

const loader = new THREE.TextureLoader();
const tex = (name) => { const t = loader.load(`${import.meta.env.BASE_URL}textures/${name}`); t.anisotropy = 8; return t; };

const CLOUD_FRAG = `
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
uniform vec3 sun; uniform sampler2D cloudMap;
void main() {
  vec4 c = texture2D(cloudMap, vUv);
  float a = c.a * dot(c.rgb, vec3(0.333));
  float lit = smoothstep(-0.1, 0.3, dot(normalize(vN), sun));
  gl_FragColor = vec4(vec3(1.0) * (0.15 + 0.85 * lit), a * 0.55 * (0.25 + 0.75 * lit));
}`;

export function createEarth() {
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, 128, 96),
    new THREE.ShaderMaterial({
      vertexShader, fragmentShader,
      uniforms: {
        sun: { value: SUN },
        dayMap: { value: tex('earth_atmos_2048.jpg') },
        nightMap: { value: tex('earth_lights_2048.png') },
        specMap: { value: tex('earth_specular_2048.jpg') },
      },
    })
  );

  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(1.012, 96, 64),
    new THREE.ShaderMaterial({
      vertexShader, fragmentShader: CLOUD_FRAG,
      uniforms: { sun: { value: SUN }, cloudMap: { value: tex('earth_clouds_1024.png') } },
      transparent: true, depthWrite: false,
    })
  );

  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(1.07, 64, 48),
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vN; void main(){ float i = pow(max(0.6 - dot(vN, vec3(0.0, 0.0, 1.0)), 0.0), 4.0); gl_FragColor = vec4(0.3, 0.65, 1.0, 1.0) * i * 1.2; }',
      side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    })
  );

  earth.add(clouds, glow);
  earth.setJ2 = (on) => earth.scale.set(1, on ? 0.9 : 0.9966, 1);
  earth.setJ2(false);
  return earth;
}