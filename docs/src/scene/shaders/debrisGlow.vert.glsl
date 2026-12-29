attribute float alt; uniform float sel, scale;
varying vec3 vColor; varying float vSel;
void main() {
  if (alt < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vSel = step(abs(float(gl_VertexID) - sel), 0.5);
  // soft colour by height: coral is closest to falling, warm gold in between, ice blue is high
  vColor = mix(vec3(1.0, 0.30, 0.18), vec3(1.0, 0.70, 0.25), smoothstep(250.0, 380.0, alt));
  vColor = mix(vColor, vec3(0.38, 0.80, 1.0), smoothstep(520.0, 660.0, alt));
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float size = vSel > 0.5 ? 26.0 : (alt < 300.0 ? 9.0 : 6.0);
  gl_PointSize = size * scale * clamp(3.7 / -mv.z, 0.7, 1.8);
  gl_Position = projectionMatrix * mv;
}
