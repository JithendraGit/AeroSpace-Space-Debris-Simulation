attribute float a; varying float vA;
void main() { vA = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }