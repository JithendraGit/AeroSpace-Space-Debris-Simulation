import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export const createBloom = (strength = 0.6, radius = 0.5, threshold = 0.85) =>
  new UnrealBloomPass(new THREE.Vector2(512, 512), strength, radius, threshold);