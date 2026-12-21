attribute float alt; uniform float sel;
varying float vHot; varying float vSel;
void main() {
  if (alt < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vHot = 1.0 - smoothstep(150.0, 450.0, alt);
  vSel = step(abs(float(gl_VertexID) - sel), 0.5);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float size = vSel > 0.5 ? 16.0 : (alt < 150.0 ? 7.0 : 2.4);
  gl_PointSize = size * (4.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}