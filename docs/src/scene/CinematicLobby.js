// Realism layer for the main view: textured Sun, planets, Moon and Earth, Milky Way haze, filmic grade.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GRADE } from './CinematicFX.js';
import { SUN } from './EarthMesh.js';

const VS = 'varying vec3 vP, vN, vW; varying vec2 vUv; void main(){ vUv = uv; vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const NOISE = `float hh(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
float nz(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hh(i), hh(i+vec3(1,0,0)), f.x), mix(hh(i+vec3(0,1,0)), hh(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hh(i+vec3(0,0,1)), hh(i+vec3(1,0,1)), f.x), mix(hh(i+vec3(0,1,1)), hh(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * nz(p); p *= 2.1; a *= 0.5; } return s; }`;
const shader = (fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, ...extra });

// seamless procedural planet maps, painted once
const h = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = (t) => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j), w = e(z - k), m = (a, b, t) => a + (b - a) * t;
  return m(m(m(h(i, j, k), h(i + 1, j, k), u), m(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), m(m(h(i, j, k + 1), h(i + 1, j, k + 1), u), m(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w);
}
const fbm = (x, y, z) => noise(x, y, z) * 0.55 + noise(x * 2.3, y * 2.3, z * 2.3) * 0.28 + noise(x * 5.7, y * 5.7, z * 5.7) * 0.17;
const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * Math.min(1, Math.max(0, t)));
function paint(fn) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 192;
  const g = c.getContext('2d'), img = g.createImageData(384, 192);
  for (let y = 0; y < 192; y++) for (let x = 0; x < 384; x++) {
    const lat = (0.5 - y / 192) * Math.PI, lon = (x / 384) * Math.PI * 2;
    img.data.set([...fn(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon), lat, lon), 255], (y * 384 + x) * 4);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const rocky = (lo, hi, pits) => (x, y, z) => { const n = fbm(x * 3, y * 3, z * 3), c = noise(x * 11, y * 11, z * 11); return mix(lo, hi, (n - 0.3) * 2.2 - (c > 0.72 ? pits : 0) + (c > 0.68 && c <= 0.72 ? pits : 0)); };
const bands = (colors, freq, warp) => (x, y, z) => { const t = (y * freq + fbm(x * 3, y * 9, z * 3) * warp + 20) % colors.length, i = Math.floor(t); return mix(colors[i], colors[(i + 1) % colors.length], t - i); };
const LOOKS = {
  Mercury: [rocky([80, 72, 66], [185, 172, 160], 0.45), 0x000000],
  Venus: [bands([[238, 214, 160], [214, 176, 112], [247, 232, 190]], 3, 2.4), 0xffd99a],
  Mars: [(x, y, z, lat) => (Math.abs(lat) > 1.3 ? [235, 232, 228] : mix([120, 52, 32], [222, 128, 70], (fbm(x * 2.5, y * 2.5, z * 2.5) - 0.3) * 2.4)), 0xff8a55],
  Jupiter: [(x, y, z, lat, lon) => { const b = bands([[226, 205, 176], [166, 112, 78], [240, 228, 205], [190, 150, 112]], 7, 1.6)(x, y, z); return mix(b, [185, 78, 48], 1.6 - Math.hypot((lat + 0.38) * 9, (lon - 2) * 5)); }, 0xf0d2aa],
  Saturn: [bands([[232, 212, 158], [198, 170, 118], [244, 229, 188]], 6, 0.6), 0xf3dfa8],
  Uranus: [bands([[160, 222, 228], [178, 232, 236]], 3, 0.3), 0x9ff4ff],
  Neptune: [bands([[52, 90, 200], [72, 122, 232], [44, 74, 170]], 3, 1.1), 0x5f8cff],
};
const PLANET = `uniform sampler2D map; uniform vec3 sunPos, rim; varying vec3 vN, vW; varying vec2 vUv;
  void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW), l = normalize(sunPos - vW);
    float day = smoothstep(-0.25, 0.9, dot(n, l)); float edge = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    gl_FragColor = vec4(texture2D(map, vUv).rgb * (0.12 + 1.25 * day) * (0.55 + 0.45 * max(dot(n, v), 0.0)) + rim * edge * (0.15 + day), 1.0); }`;

const EARTH = `uniform sampler2D dayMap, nightMap, specMap; uniform vec3 sun; varying vec3 vN, vW; varying vec2 vUv;
  vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
  void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
    float sea = texture2D(specMap, vUv).r, nl = dot(n, sun), day = smoothstep(-0.12, 0.35, nl);
    vec2 px = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    float slope = dot(texture2D(dayMap, vUv - px).rgb - texture2D(dayMap, vUv + px).rgb, vec3(0.333));
    vec3 land = lin(texture2D(dayMap, vUv).rgb) * (0.1 + 1.5 * max(nl, 0.0)) * (1.0 + (1.0 - sea) * slope * 2.5);
    vec3 night = lin(texture2D(nightMap, vUv).rgb) * vec3(2.2, 1.6, 0.9) + lin(texture2D(dayMap, vUv).rgb) * 0.025;
    vec3 c = mix(night, land, day);
    float edge = pow(1.0 - max(dot(n, v), 0.0), 2.5);
    c = mix(c, vec3(0.16, 0.42, 0.95), edge * day * 0.75) + vec3(0.5, 0.3, 0.18) * edge * exp(-30.0 * nl * nl) * 0.08 + vec3(0.02, 0.07, 0.22) * edge;
    gl_FragColor = vec4(c, 1.0); }`;

export function addLobby(renderer, sm) {
  const { scene, cam, comp, sky, earth } = sm, time = { value: 0 }, sunPos = { value: new THREE.Vector3() };
  const [sun, , moon] = sky.children;
  sky.children.forEach((o) => { if (o.isLine) o.visible = false; });   // the long blue line across the screen

  // Sun: boiling photosphere with sunspots and limb darkening, plus a streaming corona
  sun.material.visible = false; sun.scale.z = sun.scale.x;              // sprites are flat in z by default
  const surface = new THREE.Mesh(new THREE.SphereGeometry(0.17, 96, 64), shader(`${NOISE} uniform float time; varying vec3 vP, vN, vW;
    void main(){ vec3 p = vP * 38.0; float cells = fbm(p * 1.6 + vec3(time * 0.18)), flow = fbm(p * 0.5 - vec3(time * 0.05)), spot = smoothstep(0.66, 0.74, fbm(p * 0.42 + 7.0));
      float mu = max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0);
      vec3 c = mix(vec3(0.75, 0.13, 0.0), vec3(1.65, 0.8, 0.16), smoothstep(0.28, 0.72, cells * 0.6 + flow * 0.4));
      gl_FragColor = vec4(c * (0.35 + 0.65 * pow(mu, 0.55)) * (1.0 - 0.75 * spot), 1.0); }`, { time }));
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), shader(`${NOISE} uniform float time; varying vec2 vUv;
    void main(){ vec2 q = (vUv - 0.5) * 1.1; float r = length(q) / 0.17, a = atan(q.y, q.x);
      float streak = fbm(vec3(cos(a) * 5.0, sin(a) * 5.0, r * 0.8 - time * 0.12));
      float glow = exp(-(r - 1.0) * (3.2 - 2.0 * streak)) * step(0.97, r) * smoothstep(3.2, 1.6, r);
      gl_FragColor = vec4(vec3(1.6, 0.6, 0.12) * glow * (0.35 + streak), 1.0); }`, { time }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  corona.onBeforeRender = (r, s, camera) => { corona.lookAt(camera.position); corona.updateMatrixWorld(); };
  sun.add(surface, corona);

  // planets: high-poly spheres with painted surfaces, lit from the Sun's direction
  Object.values(LOOKS).forEach(([fn, rim], i) => {
    const sprite = sky.children[4 + i * 2], saturn = i === 4;
    sprite.material.visible = false; sprite.scale.z = sprite.scale.x;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 64, 48), shader(PLANET, { map: { value: paint(fn) }, sunPos, rim: { value: new THREE.Color(rim).multiplyScalar(0.6) } }));
    ball.rotation.z = saturn ? 0.45 : 0.1;
    if (saturn) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.64, 1.1, 128, 1), shader('varying vec3 vP; void main(){ float r = length(vP.xy); float b = 0.55 + 0.45 * sin(r * 90.0) * sin(r * 37.0); float gap = step(0.012, abs(r - 0.9)); gl_FragColor = vec4(vec3(0.75, 0.62, 0.42) * (0.6 + b), b * gap * 0.85); }', {}, { transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2 + 0.35; ball.add(ring);
    }
    sprite.add(ball);
  });

  // Moon with craters
  const moonDir = moon.material.uniforms.sunDir;
  moon.geometry = new THREE.SphereGeometry(moon.geometry.parameters.radius, 96, 64);
  moon.material = shader('uniform sampler2D map; uniform vec3 sunDir; varying vec3 vN; varying vec2 vUv; void main(){ float d = smoothstep(-0.05, 0.8, dot(normalize(vN), normalize(sunDir))); gl_FragColor = vec4(texture2D(map, vUv).rgb * (0.03 + 1.3 * d), 1.0); }',
    { map: { value: paint(rocky([70, 70, 72], [190, 188, 182], 0.4)) }, sunDir: moonDir });

  // Earth: finer mesh, relief, warm night lights and a blue-to-sunset atmosphere
  const u = earth.material.uniforms;
  earth.geometry = new THREE.SphereGeometry(1, 160, 120);
  earth.material = shader(EARTH, u);

  // Milky Way at its real position in the sky: warm central bulge, dark dust rifts, painted once
  const eq = (ra, dec) => { const a = ra * Math.PI / 180, d = dec * Math.PI / 180; return new THREE.Vector3(Math.cos(d) * Math.cos(a), Math.sin(d), -Math.cos(d) * Math.sin(a)); };
  const N = eq(192.859, 27.128), C = eq(266.405, -28.936), B = new THREE.Vector3().crossVectors(N, C);   // galactic pole and centre
  const sky2 = new THREE.WebGLCubeRenderTarget(2048);
  const paintSky = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 48), new THREE.ShaderMaterial({ uniforms: { N: { value: N }, C: { value: C }, B: { value: B } }, side: THREE.BackSide,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 N, C, B; varying vec3 vDir;
    float hh(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float nz(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(mix(hh(i), hh(i+vec3(1,0,0)), f.x), mix(hh(i+vec3(0,1,0)), hh(i+vec3(1,1,0)), f.x), f.y),
                 mix(mix(hh(i+vec3(0,0,1)), hh(i+vec3(1,0,1)), f.x), mix(hh(i+vec3(0,1,1)), hh(i+vec3(1,1,1)), f.x), f.y), f.z); }
    float fine(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 7; i++) { s += a * nz(p); p = p * 2.13 + 1.7; a *= 0.53; } return s; }
    float ridge(vec3 p){ float s = 0.0, a = 0.55; for (int i = 0; i < 5; i++) { float r = 1.0 - abs(nz(p) * 2.0 - 1.0); s += a * r * r; p = p * 2.2 + 3.1; a *= 0.5; } return s; }
    void main(){ vec3 d = normalize(vDir);
      float lat = asin(clamp(dot(d, N), -1.0, 1.0)), lon = atan(dot(d, B), dot(d, C));
      vec3 w = vec3(fine(d * 5.0), fine(d * 5.0 + 4.0), fine(d * 5.0 + 8.0)) - 0.5;
      float mid = exp(-lon * lon * 0.8), width = 0.07 + 0.10 * mid;
      float y = lat + w.x * 0.14;
      float band = exp(-pow(y / width, 2.0)), halo = exp(-pow(y / (width * 2.8), 2.0));
      float clouds = smoothstep(0.32, 0.72, fine(d * 11.0 + w * 3.0));
      float knots = smoothstep(0.5, 0.8, fine(d * 38.0 + w * 6.0));
      // outer glow: deep blue; inner band: grey violet; core: cream and amber
      vec3 c = vec3(0.012, 0.022, 0.058) * halo * (0.5 + 0.7 * mid);
      c += vec3(0.075, 0.082, 0.135) * band * (0.25 + 1.3 * clouds);
      c += vec3(0.36, 0.20, 0.085) * band * mid * (0.15 + 1.5 * clouds) * (0.55 + knots);
      c += vec3(0.62, 0.47, 0.27) * exp(-pow((y + 0.015) / 0.055, 2.0) - lon * lon * 7.0) * (0.35 + clouds + knots);
      c += vec3(0.10, 0.17, 0.34) * band * smoothstep(0.55, 0.75, fine(d * 7.0 + 11.0)) * knots * 1.6;            // young blue star clouds
      c += vec3(0.34, 0.07, 0.16) * band * smoothstep(0.73, 0.82, fine(d * 24.0 + 21.0));                          // pink gas nebulae
      // branching dust lanes, thickest along the middle of the band
      float lane = exp(-pow((y + w.y * 0.12) / (width * 0.6), 2.0));
      float fil = smoothstep(0.55, 0.76, ridge(d * 9.0 + w * 5.0)) * smoothstep(0.36, 0.6, fine(d * 6.0 + w * 2.0 + 2.0));
      float thin = smoothstep(0.64, 0.80, ridge(d * 30.0 + w * 9.0));
      float dust = clamp(fil * lane * 1.15 + thin * band * 0.5, 0.0, 0.93);
      c = mix(c, vec3(0.020, 0.010, 0.008) * (0.4 + mid), dust);
      // countless unresolved stars, one per texture pixel so no patterns form
      float g = hh(d * 1931.7), g2 = hh(d.zxy * 2477.3);
      c *= 0.9 + 0.2 * g;                                                  // only a light grain, so it stays clean
      c += mix(vec3(0.6, 0.72, 1.0), vec3(1.0, 0.82, 0.6), g2) * step(0.9982 - 0.012 * band * (1.0 - dust), g) * (0.12 + 0.7 * g2 * g2);
      gl_FragColor = vec4(pow(c * 0.75 + vec3(0.0012, 0.0016, 0.0035), vec3(1.0 / 2.2)) + (g2 - 0.5) / 255.0, 1.0); }` }));
  const paintScene = new THREE.Scene(); paintScene.add(paintSky);
  new THREE.CubeCamera(0.1, 100, sky2).update(renderer, paintScene);
  const milky = new THREE.Mesh(new THREE.SphereGeometry(500, 64, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { map: { value: sky2.texture } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform samplerCube map; varying vec3 vDir; void main(){ gl_FragColor = vec4(pow(textureCube(map, vDir).rgb, vec3(2.2)), 1.0); }' }));
  milky.renderOrder = -10; scene.add(milky);

  // fine pinpoint stars, crowded along the galaxy and sparse elsewhere
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.28318 * Math.random());
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const dg = dot.getContext('2d'), fade = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
  fade.addColorStop(0, '#fff'); fade.addColorStop(0.45, '#fff'); fade.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = fade; dg.fillRect(0, 0, 32, 32);
  const round = new THREE.CanvasTexture(dot);
  [[9000, 1.6, 0.45], [1400, 2.4, 0.8], [90, 3.8, 1.3]].forEach(([count, size, bright]) => {
    const pos = [], col = [], d = new THREE.Vector3(), tints = [[1, 1, 1], [0.75, 0.83, 1], [1, 0.9, 0.75]];
    for (let i = 0; i < count; i++) {
      if (i % 5 < 3) { const lon = gauss() * 1.4, lat = gauss() * 0.13; d.copy(C).multiplyScalar(Math.cos(lat) * Math.cos(lon)).addScaledVector(B, Math.cos(lat) * Math.sin(lon)).addScaledVector(N, Math.sin(lat)); }
      else d.set(gauss(), gauss(), gauss()).normalize();
      pos.push(d.x * 480, d.y * 480, d.z * 480);
      const k = bright * (0.25 + 0.75 * Math.random() ** 3); col.push(...tints[i % 3].map((t) => t * k));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    milky.add(new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, depthWrite: false, map: round, transparent: true, blending: THREE.AdditiveBlending })));
  });
  sm.stars.removeFromParent();                       // the old star shell showed up as a ball of dots when zoomed out
  sm.ctl.maxDistance = 9;
  cam.far = 1500; cam.updateProjectionMatrix();

  // post: light rays from the Sun, gentle motion blur, ACES filmic grade
  comp.addPass(new ShaderPass(GRADE));
  comp.setPixelRatio(Math.min(devicePixelRatio, 1.5));                  // match the screen, so nothing looks soft
  const render = comp.render.bind(comp), clock = new THREE.Clock();
  let frames = 0, total = 0, fast = true;
  comp.render = () => {
    const dt = clock.getDelta();
    time.value += dt;
    sun.getWorldPosition(sunPos.value);
    SUN.copy(sunPos.value).normalize();                        // daylight now comes from the drawn Sun
    milky.position.copy(cam.position);
    if (fast && dt < 0.5) { total += dt; if (++frames === 90) { if (total / frames > 0.028) { fast = false; comp.setPixelRatio(1); } frames = 0; total = 0; } }
    render();
  };
}
