import * as THREE from "three";
import type { OrbGraph } from "../model";
import { rng } from "../random";

/**
 * Punkty-notatki (O12): jeden `Points` z shaderem. Pozycja = mix(intro → kula, tween 2D, morfologia 3D↔2D);
 * obrót kuli przez uniform `uRot` (dotyczy tylko części 3D, płaszczyzna 2D się nie obraca).
 */
const VERTEX = /* glsl */ `
attribute vec3 aStart;
attribute vec3 aSphere;
attribute vec3 aFrom2d;
attribute vec3 aTo2d;
attribute vec3 aColor;
attribute float aSize;
attribute float aDim;
attribute float aPulse;
attribute float aR2From;
attribute float aR2To;
uniform float uIntro;
uniform float uSkills;
uniform float uTween;
uniform float uMix;
uniform float uTime;
uniform float uPixelRatio;
uniform float uPointScale;
uniform float uViewportH;
uniform float uDisk;
uniform mat3 uRot;
varying vec3 vColor;
varying float vAlpha;
varying float vMix;
varying float vDisk;
void main() {
  vec3 p3 = uRot * mix(aStart, aSphere, uIntro);
  vec3 p2 = mix(aFrom2d, aTo2d, uTween);
  vec3 pos = mix(p3, p2, uMix);
  // Widok „Skille”: kropki notatek zapadają się do środka sceny (koła skilli wyrastają stamtąd).
  pos *= 1.0 - uSkills;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float pulse = 1.0 + aPulse * 0.7 * (0.5 + 0.5 * sin(uTime * 6.0));
  float size3 = aSize * uPointScale * uPixelRatio / -mv.z;
  // 2D: średnica bąbla notatki w pikselach (promień z circle packingu).
  float r2 = mix(aR2From, aR2To, uTween);
  float size2 = 2.0 * r2 * projectionMatrix[1][1] * 0.5 * uViewportH * uPixelRatio / -mv.z;
  // Kropka świecąca (Rings) potrzebuje zapasu na poświatę.
  size2 *= mix(1.7, 1.0, uDisk);
  vDisk = uDisk;
  gl_PointSize = mix(size3, max(size2, 2.0 * uPixelRatio), uMix) * pulse;
  vMix = uMix;
  // Tylna strona kuli ciemniejsza (głębia), w 2D wszystko jednakowo.
  vec3 toCam = normalize(cameraPosition - pos);
  float facing = smoothstep(-0.35, 0.45, dot(normalize(p3), toCam));
  float depth = mix(mix(0.28, 1.0, facing), 1.0, uMix);
  // Paleta jest w sRGB, a potok renderowania liniowy (bloom): przeliczenie, żeby kolory nie były wyprane.
  vColor = pow(aColor, vec3(2.2));
  vAlpha = aDim * depth * (1.0 - smoothstep(0.3, 1.0, uSkills));
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vMix;
varying float vDisk;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  // 3D: świecący punkt; 2D: bąbel z jaśniejszym brzegiem.
  float core = exp(-d * d * 5.0);
  float glow = core + smoothstep(1.0, 0.6, d) * 0.25;
  float disk = smoothstep(1.0, 0.9, d) * (0.35 + 0.5 * smoothstep(0.55, 0.95, d));
  // 2D: bąbel (Circle, Force) albo ostra kropka z cienkim halo (Rings), zależnie od uDisk.
  // Ostra krawędź jest celowa: miękka poświata z 3D plus bloom rozmywały Rings.
  float dotCore = smoothstep(0.6, 0.52, d);
  float dotHalo = smoothstep(1.0, 0.6, d) * 0.18;
  float dotA = dotCore + dotHalo;
  float flat2 = mix(dotA, disk, vDisk);
  float a = mix(glow, flat2, vMix) * vAlpha;
  vec3 dotCol = vColor * mix(0.5, 1.0, dotCore);
  vec3 col = mix(vColor * (0.55 + 0.9 * core), mix(dotCol, vColor * 0.9, vDisk), vMix);
  gl_FragColor = vec4(col, a);
}
`;

export type PointsLayer = {
  object: THREE.Points;
  material: THREE.ShaderMaterial;
  /** Jasność węzłów 0..1 (izolacja kategorii, wyszukiwanie). */
  setDim(dim: Float32Array): void;
  /** 1 = węzeł pulsuje (trafienie wyszukiwania). */
  setPulse(pulse: Float32Array): void;
  /** Nowy układ 2D (pozycje i promienie kropek): obecny stan staje się startem tweenu. */
  setTarget2d(next: Float32Array, nextRadii: Float32Array): void;
  /** Bieżąca pozycja węzła `i` (jak w shaderze), do pickingu i łuków. */
  positionOf(i: number, out: THREE.Vector3): THREE.Vector3;
  dispose(): void;
};

/** Losowy (deterministyczny) punkt startu intro: w powłoce r ∈ [2, 4]. */
function introStarts(n: number): Float32Array {
  const rand = rng(2030);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    const z = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - z * z);
    const r = 2 + rand() * 2;
    out.set([s * Math.cos(a) * r, z * r, s * Math.sin(a) * r], i * 3);
  }
  return out;
}

export function createPoints(
  g: OrbGraph,
  sphere: Float32Array,
  plane: Float32Array,
  radii2d: Float32Array,
  pixelRatio: number
): PointsLayer {
  const n = g.ids.length;
  const geo = new THREE.BufferGeometry();
  const start = introStarts(n);
  const from2d = plane.slice();
  const to2d = plane.slice();
  const dim = new Float32Array(n).fill(1);
  const pulse = new Float32Array(n);
  geo.setAttribute("position", new THREE.BufferAttribute(sphere.slice(), 3));
  geo.setAttribute("aStart", new THREE.BufferAttribute(start, 3));
  geo.setAttribute("aSphere", new THREE.BufferAttribute(sphere, 3));
  geo.setAttribute("aFrom2d", new THREE.BufferAttribute(from2d, 3));
  geo.setAttribute("aTo2d", new THREE.BufferAttribute(to2d, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(g.colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(g.size, 1));
  geo.setAttribute("aDim", new THREE.BufferAttribute(dim, 1));
  geo.setAttribute("aPulse", new THREE.BufferAttribute(pulse, 1));
  const r2From = radii2d.slice();
  const r2To = radii2d.slice();
  geo.setAttribute("aR2From", new THREE.BufferAttribute(r2From, 1));
  geo.setAttribute("aR2To", new THREE.BufferAttribute(r2To, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uIntro: { value: 0 },
      /** Widok „Skille”: 0 = mapa, 1 = kropki zapadnięte do środka i zgaszone. */
      uSkills: { value: 0 },
      uTween: { value: 1 },
      uMix: { value: 0 },
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uPointScale: { value: 14 },
      uViewportH: { value: 800 },
      uDisk: { value: 1 },
      uRot: { value: new THREE.Matrix3() },
    },
  });
  const object = new THREE.Points(geo, material);
  object.frustumCulled = false;

  const attr = (name: string) => geo.getAttribute(name) as THREE.BufferAttribute;
  const tmp3 = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();

  return {
    object,
    material,
    setDim(values) {
      dim.set(values);
      attr("aDim").needsUpdate = true;
    },
    setPulse(values) {
      pulse.set(values);
      attr("aPulse").needsUpdate = true;
    },
    setTarget2d(next, nextRadii) {
      const t = material.uniforms.uTween.value as number;
      for (let k = 0; k < from2d.length; k += 1) from2d[k] = from2d[k] + (to2d[k] - from2d[k]) * t;
      for (let k = 0; k < r2From.length; k += 1) r2From[k] = r2From[k] + (r2To[k] - r2From[k]) * t;
      to2d.set(next);
      r2To.set(nextRadii);
      attr("aFrom2d").needsUpdate = true;
      attr("aTo2d").needsUpdate = true;
      attr("aR2From").needsUpdate = true;
      attr("aR2To").needsUpdate = true;
      material.uniforms.uTween.value = 0;
    },
    positionOf(i, out) {
      const u = material.uniforms;
      const intro = u.uIntro.value as number;
      const tween = u.uTween.value as number;
      const mix = u.uMix.value as number;
      tmp3
        .set(
          start[i * 3] + (sphere[i * 3] - start[i * 3]) * intro,
          start[i * 3 + 1] + (sphere[i * 3 + 1] - start[i * 3 + 1]) * intro,
          start[i * 3 + 2] + (sphere[i * 3 + 2] - start[i * 3 + 2]) * intro
        )
        .applyMatrix3(u.uRot.value as THREE.Matrix3);
      tmp2.set(
        from2d[i * 3] + (to2d[i * 3] - from2d[i * 3]) * tween,
        from2d[i * 3 + 1] + (to2d[i * 3 + 1] - from2d[i * 3 + 1]) * tween,
        0
      );
      return out.copy(tmp3).lerp(tmp2, mix);
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}
