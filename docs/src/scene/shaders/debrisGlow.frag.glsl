uniform float time; varying vec3 vColor; varying float vSel;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  // a small, smooth bead of light: pale centre, coloured edge, faint halo
  float core = 1.0 - smoothstep(0.34, 0.56, r);
  vec3 col = mix(vColor, vec3(1.0), 0.55 * (1.0 - smoothstep(0.0, 0.4, r)));
  float alpha = max(core, pow(1.0 - r, 2.0) * 0.45);
  if (vSel > 0.5) {                                   // thin ring around the chosen one
    float dotCore = 1.0 - smoothstep(0.18, 0.26, r);
    float ring = 1.0 - smoothstep(0.035, 0.085, abs(r - 0.8 - 0.05 * sin(time * 3.0)));
    col = mix(vColor, vec3(1.0), max(ring, dotCore * 0.6));
    alpha = max(ring, dotCore);
  }
  gl_FragColor = vec4(col * 0.95, alpha);
}
