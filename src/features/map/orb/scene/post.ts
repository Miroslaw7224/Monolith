import * as THREE from "three";
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  VignetteEffect,
} from "postprocessing";

/** Bloom (umiarkowany) i winieta. Aberracja chromatyczna pominięta (spec: opcjonalna). */
export function createPost(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera
) {
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new BloomEffect({
    intensity: 0.9,
    luminanceThreshold: 0.32,
    luminanceSmoothing: 0.25,
    mipmapBlur: true,
    radius: 0.55,
  });
  const vignette = new VignetteEffect({ darkness: 0.55, offset: 0.32 });
  composer.addPass(new EffectPass(camera, bloom, vignette));
  return {
    render(dt: number) {
      composer.render(dt);
    },
    setSize(w: number, h: number) {
      composer.setSize(w, h, false);
    },
    dispose() {
      composer.dispose();
    },
  };
}
