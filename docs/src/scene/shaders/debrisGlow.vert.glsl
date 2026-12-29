attribute float alt; uniform float sel, time, scale;
varying vec3 vColor; varying float vSel, vSpin;
void main() {
  if (alt < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vSel = step(abs(float(gl_VertexID) - sel), 0.5);
  // colour by height: red-orange is closest to falling, gold in between, ice blue is high
  vColor = mix(vec3(1.0, 0.22, 0.08), vec3(1.0, 0.72, 0.12), smoothstep(250.0, 380.0, alt));
  vColor = mix(vColor, vec3(0.35, 0.95, 1.0), smoothstep(520.0, 660.0, alt));
  float id = float(gl_VertexID);
  vSpin = id * 2.4 + time * (0.6 + fract(id * 0.618));              // every shard tumbles at its own rate
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float size = vSel > 0.5 ? 40.0 : (alt < 300.0 ? 16.0 : 9.0);
  gl_PointSize = size * scale * clamp(3.7 / -mv.z, 0.65, 2.2);
  gl_Position = projectionMatrix * mv;
}
