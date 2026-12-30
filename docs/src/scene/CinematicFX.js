// Realism layer for the reentry view: PBR, instanced shards, ocean reflections, god rays, color grade.
import * as THREE from 'three';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const BASE = import.meta.env.BASE_URL, R = 637.1, NP = 260;
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';

export const RAYS = { uniforms: { tDiffuse: { value: null }, center: { value: new THREE.Vector2(0.5, 0.5) }, power: { value: 0 } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 center; uniform float power; varying vec2 vUv;
  void main(){ vec4 base = texture2D(tDiffuse, vUv); vec2 step_ = (center - vUv) / 20.0; vec2 p = vUv; vec3 sum = vec3(0.0); float w = 1.0;
    for (int i = 0; i < 20; i++) { p += step_; sum += max(texture2D(tDiffuse, p).rgb - 1.2, 0.0) * w; w *= 0.85; }
    gl_FragColor = vec4(base.rgb + sum * 0.05 * power, 1.0); }` };

export const GRADE = { uniforms: { tDiffuse: { value: null } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
  vec3 aces(vec3 v){ const mat3 i = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777); const mat3 o = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
    v = i * v; vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return clamp(o * (a / b), 0.0, 1.0); }
  void main(){ vec3 c = aces(texture2D(tDiffuse, vUv).rgb * 1.15);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, 1.18) * mix(vec3(0.93, 0.99, 1.08), vec3(1.07, 1.0, 0.92), l);      // teal shadows, warm highlights
    c *= 1.0 - 0.45 * smoothstep(0.35, 0.85, distance(vUv, vec2(0.5)));                      // vignette
    gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0); }` };

// Procedural noise textures (no image files needed)
function noiseCanvas(size, paint) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), h = new Float32Array(size * size);
  for (let cell = 32, amp = 0.55; cell >= 2; cell /= 2, amp *= 0.55) {
    const n = size / cell, v = Array.from({ length: n * n }, Math.random);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / cell, fy = y / cell, x0 = fx | 0, y0 = fy | 0, u = fx - x0, t = fy - y0;
      const at = (i, j) => v[((j % n) * n) + (i % n)];
      h[y * size + x] += amp * ((at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - t) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * t);
    }
  }
  const get = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) img.data.set([...paint(get, x, y), 255], (y * size + x) * 4);
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function environment(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 p; void main(){ float y = normalize(p).y; vec3 c = y > 0.0 ? mix(vec3(0.25,0.45,0.8), vec3(0.0,0.01,0.04), y) : mix(vec3(0.25,0.45,0.8), vec3(0.03,0.06,0.1), -y * 3.0); float sun = pow(max(dot(normalize(p), normalize(vec3(-0.4,0.7,0.5))), 0.0), 200.0); gl_FragColor = vec4(c + sun * 12.0, 1.0); }' })));
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(s).texture; pm.dispose(); return tex;
}

function ocean(spec) {
  const geo = new THREE.PlaneGeometry(340, 140, 120, 60), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 40, z = p.getY(i); p.setXYZ(i, x, Math.sqrt(R * R - x * x - z * z) - R + 0.04, z); }
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { tSpec: { value: spec }, inv: { value: new THREE.Matrix3() }, time: { value: 0 } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D tSpec; uniform mat3 inv; uniform float time; varying vec3 vW;
    void main(){ vec3 d = inv * normalize(vW - vec3(0.0, -637.1, 0.0));
      float sea = texture2D(tSpec, vec2(fract(atan(d.z, -d.x) / 6.28318), asin(clamp(d.y, -1.0, 1.0)) / 3.14159 + 0.5)).r;
      vec2 q = vW.xz; vec2 g = vec2(0.0);
      for (int i = 0; i < 5; i++) { float f = 0.7 * pow(1.8, float(i)), a = float(i) * 2.3; vec2 k = vec2(cos(a), sin(a));
        g += k * cos(dot(q, k) * f + time * (0.8 + 0.3 * float(i))) * 0.09; }
      g *= 1.0 / (1.0 + distance(cameraPosition, vW) * 0.08);          // calm far water so waves don't tile
      vec3 n = normalize(vec3(-g.x, 1.0, -g.y)), v = normalize(cameraPosition - vW), sun = normalize(vec3(-0.4, 0.75, 0.5));
      float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
      vec3 c = mix(vec3(0.004, 0.045, 0.12), vec3(0.22, 0.45, 0.8), fres);
      c += vec3(1.0, 0.85, 0.6) * pow(max(dot(reflect(-sun, n), v), 0.0), 90.0) * 1.6;
      gl_FragColor = vec4(c, smoothstep(0.2, 0.7, sea) * 0.92); }` });
  return new THREE.Mesh(geo, material);
}

export function addCinematics(renderer, fx, composer) {
  const scene = fx.scene, loader = new THREE.TextureLoader();
  scene.environment = environment(renderer);

  // no guide lines, altitude bands or layer names: just the scene
  scene.children.forEach((o) => {
    if (o.isLine || (o.isMesh && o.geometry.type === 'BufferGeometry' && o.material.isMeshBasicMaterial) || o.isSprite) o.visible = false;
    else if (o.isAmbientLight) o.intensity = 0.3;
  });
  const sun = scene.children.find((o) => o.isDirectionalLight);
  sun.intensity = 3.2; sun.color.set(0xffedd5);

  // soft directional shadows that follow the action
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 90 });
  scene.add(sun.target);
  scene.fog.near = 220; scene.fog.far = 1500;

  // PBR ground with procedural surface detail, plus a cloud deck
  const detail = noiseCanvas(256, (h, x, y) => [128 + (h(x - 1, y) - h(x + 1, y)) * 700, 128 + (h(x, y - 1) - h(x, y + 1)) * 700, 255]);
  detail.repeat.set(420, 210);
  fx.earthMat = new THREE.MeshStandardMaterial({ color: 0x1d3f7a, roughness: 0.85, metalness: 0, normalMap: detail, envMapIntensity: 0.25 });
  fx.earth.material = fx.earthMat;
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(R + 0.9, 160, 120),
    new THREE.MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false, roughness: 1 }));
  loader.load(`${BASE}textures/earth_clouds_1024.png`, (t) => { t.colorSpace = THREE.SRGBColorSpace; clouds.material.map = t; clouds.material.opacity = 0.28; clouds.material.needsUpdate = true; });
  fx.earth.add(clouds);
  const water = ocean(loader.load(`${BASE}textures/earth_specular_2048.jpg`));
  scene.add(water);

  fx.earth.receiveShadow = true;

  // volumetric-style haze: drifting noise layers that the fireball lights up
  const haze = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, fire: { value: new THREE.Vector3() }, glow: { value: 0 } },
    vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w,1.0); }',
    fragmentShader: `uniform float time, glow; uniform vec3 fire; varying vec3 w;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){ vec2 p = w.xz * 0.09 + vec2(time * 0.03, 0.0); float d = n(p) * 0.6 + n(p * 2.7) * 0.3 + n(p * 6.1) * 0.1;
      float lit = glow * exp(-distance(w, fire) * 0.35);
      gl_FragColor = vec4(vec3(0.45, 0.6, 0.85) + vec3(3.0, 1.1, 0.35) * lit, smoothstep(0.45, 0.85, d) * 0.09 + lit * 0.12); }` });
  [0.7].forEach((height) => {
    const g = new THREE.PlaneGeometry(360, 160, 90, 40), q = g.attributes.position;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i) + 40, z = q.getY(i); q.setXYZ(i, x, Math.sqrt(R * R - x * x - z * z) - R + height, z); }
    const m = new THREE.Mesh(g, haze); m.material.side = THREE.DoubleSide; scene.add(m);
  });

  // high-poly rock with ambient occlusion baked into its crevices, under a clear coat
  const rock = (radius, detail) => {
    const raw = new THREE.IcosahedronGeometry(radius, detail); raw.deleteAttribute('normal'); raw.deleteAttribute('uv');
    const g = mergeVertices(raw), q = g.attributes.position, colors = [], uv = [], d = new THREE.Vector3();
    for (let i = 0; i < q.count; i++) {
      d.fromBufferAttribute(q, i).normalize();
      const n = 0.22 * Math.sin(3.1 * d.x + 2.3 * d.y + 4.2 * d.z) + 0.12 * Math.sin(7.7 * d.y - 6.1 * d.z + 1.7) * Math.sin(5.3 * d.x + 2) + 0.06 * Math.sin(17 * d.x + 13 * d.z) * Math.sin(19 * d.y);
      const ao = THREE.MathUtils.clamp(0.75 + n * 1.6, 0.25, 1);
      colors.push(ao, ao, ao); uv.push(Math.atan2(d.z, d.x) / 3.14159, d.y);
      q.setXYZ(i, d.x * radius * (1 + n), d.y * radius * (1 + n) * 0.75, d.z * radius * (1 + n) * 1.15);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals(); return g;
  };
  const chunk = rock(1, 8), body = rock(1, 24);   // built once and reused
  const coat = (old, extra) => new THREE.MeshPhysicalMaterial({ color: old.color, emissive: 0x000000, side: old.side, clearcoat: 0.6, clearcoatRoughness: 0.25, ...metal, ...extra });

  // scorched-metal PBR maps
  const albedo = noiseCanvas(128, (h, x, y) => { const v = 60 + h(x, y) * 190; return [v, v * 0.95, v * 0.9]; });
  albedo.colorSpace = THREE.SRGBColorSpace;
  const rough = noiseCanvas(128, (h, x, y) => { const v = 40 + h(x, y) * 200; return [v, v, v]; });
  const metal = { map: albedo, roughnessMap: rough, roughness: 1, metalness: 0.9, bumpMap: rough, bumpScale: 0.6 };

  // procedural instancing: tumbling glowing shards shed by the object
  const shardGeo = new THREE.IcosahedronGeometry(1, 0), sp = shardGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) { const k = 0.6 + 0.8 * Math.abs(Math.sin(sp.getX(i) * 12.9 + sp.getY(i) * 78.2 + sp.getZ(i) * 37.7)); sp.setXYZ(i, sp.getX(i) * k * 1.6, sp.getY(i) * k * 0.35, sp.getZ(i) * k); }
  shardGeo.computeVertexNormals();
  const shardMat = new THREE.MeshStandardMaterial({ ...metal, flatShading: true });
  shardMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor; diffuseColor.rgb = vec3(0.22);'); };
  const shards = new THREE.InstancedMesh(shardGeo, shardMat, NP); shards.frustumCulled = false;
  const parts = Array.from({ length: NP }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, s: 0, spin: Math.random() * 9 }));
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  dummy.scale.setScalar(0); dummy.updateMatrix();
  for (let i = 0; i < NP; i++) { shards.setMatrixAt(i, dummy.matrix); shards.setColorAt(i, col.setRGB(0, 0, 0)); }
  scene.add(shards);
  let next = 0;
  const spawn = (at, size) => {
    const q = parts[next++ % NP], r = () => Math.random() - 0.5;
    q.p.copy(at).add(dummy.position.set(r(), r(), r()).multiplyScalar(size * 3));
    q.v.set(-1.5 - Math.random() * 3, r() * 0.8, r() * 1.2); q.max = q.life = 0.8 + Math.random() * 1.8; q.s = size * (0.3 + Math.random());
  };

  // turbulent plasma sheath around the body
  const sheath = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, heat: { value: 0 } },
    vertexShader: 'uniform float time; varying float f; varying vec3 q; void main(){ q = position; vec3 p = position * (1.0 + 0.12 * sin(position.y * 9.0 + time * 14.0) * sin(position.z * 11.0 - time * 9.0)); if (p.x < 0.0) p.x *= 2.6; vec4 m = modelViewMatrix * vec4(p,1.0); f = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-m.xyz))); gl_Position = projectionMatrix * m; }',
    fragmentShader: 'uniform float heat; uniform float time; varying float f; varying vec3 q; void main(){ float n = 0.75 + 0.25 * sin(q.x * 14.0 + time * 22.0) * sin(q.y * 17.0); vec3 c = mix(vec3(1.0,0.22,0.04), vec3(1.0,0.8,0.5), clamp(q.x, 0.0, 1.0)); gl_FragColor = vec4(c * 2.2 * n, pow(f, 1.6) * (1.0 - f * 0.35) * heat); }' }));
  scene.add(sheath);

  // space above, a thin blue limb of air on the horizon
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 d;
    void main(){ vec3 n = normalize(d); float up = n.y + 0.19;                                  // the horizon sits below eye level up here
      vec3 c = mix(vec3(0.0015, 0.003, 0.012), vec3(0.02, 0.09, 0.3), exp(-max(up, 0.0) * 9.0));
      c += vec3(0.25, 0.55, 1.0) * exp(-abs(up) * 38.0) * 0.35;
      c += vec3(1.0, 0.55, 0.25) * pow(max(dot(n, normalize(vec3(-0.5, -0.1, -0.85))), 0.0), 40.0) * 0.5;   // low sun
      gl_FragColor = vec4(c, 1.0); }` }));
  sky.renderOrder = -10; scene.add(sky);
  const limb = new THREE.Mesh(new THREE.SphereGeometry(R + 4.5, 256, 192), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 n, w; void main(){ n = normalize(mat3(modelMatrix) * normal); w = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w,1.0); }',
    fragmentShader: 'varying vec3 n, w; void main(){ float rim = pow(1.0 - abs(dot(normalize(n), normalize(cameraPosition - w))), 6.0); gl_FragColor = vec4(vec3(0.16, 0.45, 1.0) * rim * 0.3, 1.0); }' }));
  limb.position.set(0, -R, 0); scene.add(limb);

  // streaming plasma wake: faint violet as the air is first felt, then white-orange
  const cone = new THREE.ConeGeometry(1, 1, 48, 24, true); cone.rotateZ(Math.PI / 2); cone.translate(-0.5, 0, 0);
  const wake = new THREE.Mesh(cone, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, heat: { value: 0 } },
    vertexShader: 'varying float along, face; varying vec3 q; void main(){ q = position; along = -position.x; vec4 m = modelViewMatrix * vec4(position,1.0); face = abs(dot(normalize(normalMatrix * normal), normalize(-m.xyz))); gl_Position = projectionMatrix * m; }',
    fragmentShader: `uniform float time, heat; varying float along, face; varying vec3 q;
    void main(){ float a = atan(q.z, q.y);
      float streak = 0.55 + 0.45 * sin(a * 9.0 + sin(along * 17.0 - time * 14.0) * 2.0) * sin(along * 41.0 - time * 31.0 + a * 4.0);
      vec3 hot = mix(vec3(2.6, 1.7, 0.9), vec3(1.4, 0.3, 0.05), smoothstep(0.0, 0.7, along));
      vec3 c = mix(vec3(0.45, 0.3, 1.2), hot, smoothstep(0.1, 0.65, heat));
      gl_FragColor = vec4(c * streak * pow(1.0 - along, 1.7) * pow(face, 1.5) * (0.3 + heat), 1.0); }` }));
  scene.add(wake);

  // soft round sparks instead of square particles
  const puff = document.createElement('canvas'); puff.width = puff.height = 64;
  const pg = puff.getContext('2d'), soft = pg.createRadialGradient(32, 32, 0, 32, 32, 32);
  soft.addColorStop(0, 'rgba(255,255,255,1)'); soft.addColorStop(0.4, 'rgba(255,255,255,0.6)'); soft.addColorStop(1, 'rgba(255,255,255,0)');
  pg.fillStyle = soft; pg.fillRect(0, 0, 64, 64);
  const round = new THREE.CanvasTexture(puff);

  const rays = new ShaderPass(RAYS);
  composer.addPass(rays);
  let slow = 0, frames = 0, sharp = true;
  composer.setPixelRatio(1);
  const blur = new AfterimagePass(0); composer.addPass(blur);                       // motion blur while things move
  composer.addPass(new ShaderPass(GRADE));

  const restart = fx.restart.bind(fx), update = fx.update.bind(fx), v = new THREE.Vector3();
  fx.restart = () => {
    restart();
    parts.forEach((q) => { q.life = 0; });
    fx.earth.updateMatrixWorld();
    water.material.uniforms.inv.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(fx.earth.quaternion.clone().invert()));
    fx.bodyMats = [];
    fx.bodyObj.traverse((o) => {
      if (!o.isMesh) return;
      const fragment = o.geometry.type === 'IcosahedronGeometry';
      if (fragment) { o.geometry = body; o.scale.setScalar(0.42 * fx.bodyScale); }
      o.material = coat(o.material, fragment ? { vertexColors: true } : {});
      o.castShadow = o.receiveShadow = true; fx.bodyMats.push(o.material);
    });
    fx.frags.forEach((f) => { f.mat = coat(f.mat, { vertexColors: true }); f.mesh.material = f.mat; f.mesh.geometry = chunk; f.mesh.castShadow = f.mesh.receiveShadow = true; });
  };
  fx.update = (dt) => {
    const before = fx.t;
    update(dt);
    if (!fx.model) return;
    const sdt = Math.max(0, fx.t - before), heat = fx.bodyHolder.visible && fx.glow.visible ? Math.min(1, fx.glow.material.opacity) : 0;
    const altKm = (Math.hypot(fx.bodyHolder.position.x, fx.bodyHolder.position.y + R, fx.bodyHolder.position.z) - R) * 10;
    const burn = 0.22 + 0.78 * (1 - THREE.MathUtils.smoothstep(altKm, 78, 112));
    const fire = heat * burn;
    fx.glow.scale.multiplyScalar(burn); fx.core.scale.multiplyScalar(burn);
    fx.bow.visible = false; fx.drop.visible = false;                                   // replaced by the sheath
    fx.bodyHolder.scale.multiplyScalar(2.4);                 // big enough to read its shape and texture
    fx.glow.scale.multiplyScalar(0.45); fx.core.scale.multiplyScalar(0.5); fx.glow.material.opacity *= 0.6;
    sheath.visible = fire > 0.12; sheath.position.copy(fx.bodyHolder.position);
    sheath.scale.setScalar(fx.bodyScale * (1.0 + 1.3 * fire));
    sky.position.copy(fx.cam.position);
    wake.visible = fx.bodyHolder.visible; wake.position.copy(fx.bodyHolder.position);
    wake.scale.set(fx.bodyScale * (4 + 16 * fire), fx.bodyScale * (0.5 + 0.9 * fire), fx.bodyScale * (0.5 + 0.9 * fire));
    wake.material.uniforms.time.value += sdt; wake.material.uniforms.heat.value = fire;
    if (sdt > 0) { const j = fx.bodyScale * fire * 0.03; fx.cam.position.x += (Math.random() - 0.5) * j; fx.cam.position.y += (Math.random() - 0.5) * j; }   // buffeting
    const high = THREE.MathUtils.smoothstep(altKm, 60, 112); v.copy(fx.look); v.y += 0.8 * high; v.x += 1.5 * high; fx.cam.lookAt(v); fx.cam.updateMatrixWorld();
    scene.traverse((o) => { if (o.isPoints && !o.material.map && !o.material.isShaderMaterial) { o.material.map = round; o.material.transparent = true; o.material.depthWrite = false; o.material.needsUpdate = true; } });
    // hide the big floating captions high in the sky; the panel already says the same thing
    scene.traverse((o) => { if (o.isSprite && o.scale.x > o.scale.y * 2.5 && o.getWorldPosition(v).y > 4) o.visible = false; });
    sheath.material.uniforms.time.value += sdt; sheath.material.uniforms.heat.value = fire;
    water.material.uniforms.time.value += dt;
    // if this computer is struggling, render the reentry view at a lower resolution
    if (sharp && ++frames > 20) { slow += dt; if (frames > 80) { if (slow / 60 > 0.028) { composer.setPixelRatio(0.7); sharp = false; } frames = 0; slow = 0; } }
    clouds.rotation.y += dt * 0.0002;
    haze.uniforms.time.value += dt; haze.uniforms.fire.value.copy(fx.glow.position); haze.uniforms.glow.value = fx.glow.visible ? fx.glow.material.opacity : 0;
    sun.target.position.copy(fx.look); sun.position.copy(fx.look).add(v.set(-18, 36, 24));
    blur.uniforms.damp.value = 0.5; blur.enabled = sharp && sdt > 0;
    if (sdt > 0) {
      if (fire > 0.3) for (let k = 0; k < fire * 4; k++) spawn(fx.bodyHolder.position, 0.14);
      fx.frags.forEach((f) => { if (f.mesh.visible && !f.dead && f.landT === null && Math.random() < 0.3) spawn(f.mesh.position, 0.09); });
    }
    parts.forEach((q, i) => {
      if (q.life > 0 && sdt > 0) { q.life -= sdt; q.p.addScaledVector(q.v, sdt); q.v.multiplyScalar(1 - 0.6 * sdt); q.v.y -= 0.35 * sdt; q.spin += sdt * 6; }
      const k = Math.max(0, q.life / q.max);
      dummy.position.copy(q.p); dummy.rotation.set(q.spin, q.spin * 0.7, q.spin * 0.4); dummy.scale.setScalar(k > 0 ? q.s * (0.4 + 0.6 * k) : 0); dummy.updateMatrix();
      shards.setMatrixAt(i, dummy.matrix); shards.setColorAt(i, col.setRGB(4 * k, 1.6 * k * k, 0.6 * k * k * k));
    });
    shards.instanceMatrix.needsUpdate = true; shards.instanceColor.needsUpdate = true;
    v.copy(fx.glow.position).project(fx.cam);
    rays.uniforms.center.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    rays.uniforms.power.value = fx.glow.visible && v.z < 1 ? fx.glow.material.opacity * 1.6 : 0;
    rays.enabled = sharp && rays.uniforms.power.value > 0.1;              // skip passes that add nothing
  };
}
