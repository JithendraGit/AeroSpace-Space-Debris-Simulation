varying float vHot; varying float vSel;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  vec3 c = mix(vec3(0.31, 0.85, 0.91), vec3(1.0, 0.42, 0.2), vHot);
  if (vSel > 0.5) c = vec3(1.0, 0.71, 0.15);
  gl_FragColor = vec4(c * (1.0 - r * 0.5), 1.0 - r);
}