import * as THREE from "three";
import type { OrbGraph } from "../model";
import { rng } from "../random";

const VERTEX = /* glsl */ `
attribute vec3 aColor;
attribute float aSeed;
uniform mat3 uRot;
uniform float uTime;
uniform float uPixelRatio;
uniform float uAlpha;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec3 p = uRot * position;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (3.0 + 4.0 * fract(aSeed * 7.0)) * uPixelRatio * 3.4 / -mv.z;
  float twinkle = 0.6 + 0.4 * sin(uTime * (0.6 + aSeed) + aSeed * 40.0);
  vColor = aColor;
  vAlpha = uAlpha * twinkle;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  gl_FragColor = vec4(vColor, exp(-d * d * 4.0) * vAlpha);
}
`;

/** Liczba ziaren pyłu: gęsto przy małym vaulcie, zero od 1500 notatek (wtedy kula jest pełna sama). */
export function dustCount(nodes: number): number {
  return Math.max(0, 3000 - 2 * nodes);
}

/**
 * Pył dekoracyjny (§5): ziarna w kolorach płatów, 70% przy powierzchni w obrębie czapy płatu, 30% w objętości kuli.
 * Bez interakcji.
 */
export function createDust(
  g: OrbGraph,
  centers: Float32Array,
  radii: Float32Array,
  pixelRatio: number
) {
  const count = g.clusters.length === 0 ? 0 : dustCount(g.ids.length);
  const rand = rng(7224);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const total = g.clusters.reduce((a, c) => a + c.count, 0) || 1;
  const pickCluster = () => {
    let x = rand() * total;
    for (let c = 0; c < g.clusters.length; c += 1) {
      x -= g.clusters[c].count;
      if (x <= 0) return c;
    }
    return g.clusters.length - 1;
  };
  const center = new THREE.Vector3();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i += 1) {
    const c = pickCluster();
    center.set(centers[c * 3], centers[c * 3 + 1], centers[c * 3 + 2]);
    u.set(0, 1, 0).cross(center);
    if (u.lengthSq() < 1e-6) u.set(1, 0, 0).cross(center);
    u.normalize();
    v.copy(center).cross(u);
    const a = radii[c] * Math.sqrt(rand()) * 1.05;
    const phi = rand() * Math.PI * 2;
    const dir = center
      .clone()
      .multiplyScalar(Math.cos(a))
      .addScaledVector(u, Math.sin(a) * Math.cos(phi))
      .addScaledVector(v, Math.sin(a) * Math.sin(phi))
      .normalize();
    const r = rand() < 0.7 ? 0.84 + rand() * 0.16 : 0.25 + rand() * 0.6;
    pos.set([dir.x * r, dir.y * r, dir.z * r], i * 3);
    const color = new THREE.Color(g.clusters[c].color);
    col.set([color.r, color.g, color.b], i * 3);
    seed[i] = rand();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uRot: { value: new THREE.Matrix3() },
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uAlpha: { value: 0.42 },
    },
  });
  const object = new THREE.Points(geo, material);
  object.frustumCulled = false;
  return {
    object,
    material,
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}
