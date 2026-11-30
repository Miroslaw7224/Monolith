import * as THREE from "three";
import type { OrbGraph } from "../model";

const VERTEX = /* glsl */ `
attribute vec3 aColor;
varying vec3 vColor;
varying vec2 vUv;
void main() {
  vColor = pow(aColor, vec3(2.2));
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uAlpha;
varying vec3 vColor;
varying vec2 vUv;
void main() {
  float d = length(vUv);
  if (d > 1.0) discard;
  float fill = 0.07;
  float rim = smoothstep(0.93, 0.985, d) * smoothstep(1.0, 0.985, d) * 0.9;
  gl_FragColor = vec4(vColor, (fill + rim) * uAlpha);
}
`;

/** Bąble kategorii w 2D Circle: jedna instancja koła na kategorię, przezroczyste wypełnienie i świecący brzeg. */
export function createBubbles(g: OrbGraph) {
  const k = g.clusters.length;
  const geo = new THREE.PlaneGeometry(2, 2);
  const colors = new Float32Array(k * 3);
  g.clusters.forEach((c, i) => {
    const n = parseInt(c.color.slice(1), 16);
    colors.set([((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255], i * 3);
  });
  geo.setAttribute("aColor", new THREE.InstancedBufferAttribute(colors, 3));
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uAlpha: { value: 0 } },
  });
  const object = new THREE.InstancedMesh(geo, material, Math.max(1, k));
  object.count = k;
  object.frustumCulled = false;
  const m = new THREE.Matrix4();
  return {
    object,
    update(centers: Float32Array, radii: Float32Array, alpha: number) {
      material.uniforms.uAlpha.value = alpha;
      object.visible = alpha > 0.01;
      if (!object.visible) return;
      for (let c = 0; c < k; c += 1) {
        const r = radii[c];
        m.makeScale(r, r, 1).setPosition(centers[c * 3], centers[c * 3 + 1], -0.001);
        object.setMatrixAt(c, m);
      }
      object.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}
