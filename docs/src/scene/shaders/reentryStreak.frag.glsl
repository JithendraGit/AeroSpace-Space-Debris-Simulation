varying float vA;
void main() { gl_FragColor = vec4(mix(vec3(1.0, 0.71, 0.15), vec3(1.0, 0.3, 0.1), 1.0 - vA) * vA, vA); }