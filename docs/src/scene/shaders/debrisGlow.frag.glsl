uniform float time; varying vec3 vColor; varying float vSel, vSpin;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * 2.0;
  float r = length(p);
  if (r > 1.0) discard;
  float c = cos(vSpin), s = sin(vSpin);
  vec2 q = mat2(c, -s, s, c) * p;
  // a jagged five-sided fragment with a lit facet and a glossy glint
  float a = atan(q.y, q.x), edge = 0.52 * (0.8 + 0.22 * sin(a * 3.0 + 1.0) + 0.12 * sin(a * 5.0));
  float core = 1.0 - smoothstep(edge - 0.08, edge + 0.04, r);
  float rim = (1.0 - smoothstep(edge + 0.14, edge + 0.24, r)) * (1.0 - core);   // dark outline: visible on bright backgrounds
  float light = 0.8 + 0.55 * step(0.0, q.x + q.y * 0.6);
  float glint = pow(max(0.0, sin(vSpin * 1.7)), 24.0) * (1.0 - smoothstep(0.0, 0.35, length(q - 0.12)));
  float halo = pow(1.0 - r, 2.0) * 0.4;
  vec3 col = vColor * light * 1.05 + vec3(2.0) * glint;
  float alpha = max(core, max(rim * 0.85, halo));
  col = mix(vColor, col, core);
  col = mix(col, vec3(0.0), rim * 0.9);
  if (vSel > 0.5) {                                        // pulsing target ring around the chosen one
    float ring = 1.0 - smoothstep(0.03, 0.09, abs(r - 0.82 - 0.08 * sin(time * 5.0)));
    col = mix(col, vec3(3.0), ring); alpha = max(alpha, ring);
  }
  gl_FragColor = vec4(col, alpha);
}
