varying vec3 vN; varying vec3 vW; varying vec2 vUv;
uniform vec3 sun;
uniform sampler2D dayMap;
uniform sampler2D nightMap;
uniform sampler2D specMap;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  float ndl = dot(n, sun);
  float lit = smoothstep(-0.12, 0.18, ndl);

  vec3 day = texture2D(dayMap, vUv).rgb;
  vec3 lights = texture2D(nightMap, vUv).rgb;
  float ocean = texture2D(specMap, vUv).r;

  vec3 dayCol = day * (0.08 + 0.92 * max(ndl, 0.0));
  vec3 nightCol = day * 0.03 + lights * vec3(1.0, 0.78, 0.45) * 1.3;
  vec3 col = mix(nightCol, dayCol, lit);

  vec3 h = normalize(sun + v);
  col += pow(max(dot(n, h), 0.0), 140.0) * ocean * lit * 0.2;

  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * (0.15 + lit);
  col += rim * vec3(0.25, 0.55, 1.0) * 0.45;

  gl_FragColor = vec4(col, 1.0);
}