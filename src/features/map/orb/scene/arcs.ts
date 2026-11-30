import * as THREE from "three";

const SEGMENTS = 28;
const MAX_ARCS = 160;

const VERTEX = /* glsl */ `
attribute float aT;
attribute vec3 aColor;
varying float vT;
varying vec3 vColor;
void main() {
  vT = aT;
  vColor = aColor;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
varying float vT;
varying vec3 vColor;
void main() {
  float flow = smoothstep(0.75, 1.0, fract(vT * 2.5 - uTime * 0.7));
  float ends = smoothstep(0.0, 0.08, vT) * smoothstep(1.0, 0.92, vT);
  gl_FragColor = vec4(vColor, (0.28 + 0.72 * flow) * ends * uAlpha);
}
`;

/** Wysokość łuku nad punktami na kuli (r = 1), jak dotąd. */
export const ARC_LIFT_SPHERE = 0.45;
/** Łuki heks ↔ heks (r ≈ 1,45–1,75): niżej, żeby nie wychodziły daleko poza pierścienie. */
export const ARC_LIFT_RING = 0.3;

/** `lift`: wysokość łuku, domyślnie `ARC_LIFT_SPHERE`. */
export type ArcTarget = { pos: THREE.Vector3; color: THREE.Color; lift?: number };

const TOWARD_CAMERA = new THREE.Vector3(0, 0, 1);
const FALLBACK_UP = new THREE.Vector3(0, 1, 0);

/**
 * Punkt kontrolny łuku 3D: nad środkiem cięciwy, na wysokości `max(|from|,|to|)·(1 + lift·kąt)`. Przy końcach
 * prawie naprzeciw siebie kierunek `from + to` jest nieokreślony, więc łuk wygina się w stronę kamery (+z).
 */
export function arcControl3d(
  from: THREE.Vector3,
  to: THREE.Vector3,
  lift: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const r = Math.max(from.length(), to.length());
  const height = r * (1 + lift * from.angleTo(to));
  out.copy(from).add(to);
  if (out.length() >= 0.25 * r && Number.isFinite(out.x))
    return out.normalize().multiplyScalar(height);
  const chord = new THREE.Vector3().subVectors(to, from).normalize();
  const base = Math.abs(chord.dot(TOWARD_CAMERA)) > 0.9 ? FALLBACK_UP : TOWARD_CAMERA;
  return out.copy(base).addScaledVector(chord, -base.dot(chord)).normalize().multiplyScalar(height);
}

/**
 * Świecące łuki połączeń wskazanego węzła (O6): krzywe Béziera nad sferą z „przepływem” w shaderze.
 * Bufor ma stały rozmiar; co klatkę przeliczane są tylko końce (kula się obraca).
 */
export class Arcs {
  readonly object: THREE.LineSegments;
  private readonly geo = new THREE.BufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly pos = new Float32Array(MAX_ARCS * SEGMENTS * 2 * 3);
  private readonly col = new Float32Array(MAX_ARCS * SEGMENTS * 2 * 3);
  private readonly t = new Float32Array(MAX_ARCS * SEGMENTS * 2);

  constructor() {
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("aColor", new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute("aT", new THREE.BufferAttribute(this.t, 1));
    this.geo.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 } },
    });
    this.object = new THREE.LineSegments(this.geo, this.material);
    this.object.frustumCulled = false;
  }

  /** `mix` 0 = łuk nad sferą, 1 = płaski łuk w 2D. */
  set(from: THREE.Vector3 | null, targets: ArcTarget[], mix: number, time: number): void {
    this.material.uniforms.uTime.value = time;
    if (!from || targets.length === 0) {
      this.geo.setDrawRange(0, 0);
      return;
    }
    const n = Math.min(MAX_ARCS, targets.length);
    const ctrl = new THREE.Vector3();
    const ctrl3 = new THREE.Vector3();
    const ctrl2 = new THREE.Vector3();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    let v = 0;
    for (let k = 0; k < n; k += 1) {
      const to = targets[k].pos;
      // 3D: punkt kontrolny nad środkiem cięciwy, tym wyżej, im dalej końce.
      arcControl3d(from, to, targets[k].lift ?? ARC_LIFT_SPHERE, ctrl3);
      if (!Number.isFinite(ctrl3.x)) ctrl3.copy(from).add(to).multiplyScalar(0.5);
      // 2D: łuk w bok od cięciwy.
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      ctrl2.set((from.x + to.x) / 2 - dy * 0.25, (from.y + to.y) / 2 + dx * 0.25, 0.02);
      ctrl.copy(ctrl3).lerp(ctrl2, mix);
      const c = targets[k].color;
      for (let s = 0; s < SEGMENTS; s += 1) {
        const t0 = s / SEGMENTS;
        const t1 = (s + 1) / SEGMENTS;
        bezier(from, ctrl, to, t0, a);
        bezier(from, ctrl, to, t1, b);
        this.pos.set([a.x, a.y, a.z, b.x, b.y, b.z], v * 3);
        this.col.set([c.r, c.g, c.b, c.r, c.g, c.b], v * 3);
        this.t[v] = t0;
        this.t[v + 1] = t1;
        v += 2;
      }
    }
    this.geo.setDrawRange(0, v);
    (this.geo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute("aColor") as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute("aT") as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.material.dispose();
  }
}

function bezier(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  t: number,
  out: THREE.Vector3
) {
  const u = 1 - t;
  return out.set(
    u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z
  );
}
