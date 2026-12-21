import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { createBloom } from './BloomPass.js';

export function createComposer(renderer, scene, camera, bloom = {}) {
  const c = new EffectComposer(renderer);
  c.addPass(new RenderPass(scene, camera));
  c.addPass(createBloom(bloom.strength, bloom.radius, bloom.threshold));
  return c;
}