import { hashString } from "../palette";
import type { OrbGraph } from "../model";
import { hilbertIndex, similarityOrder } from "./order";
import type { LayoutResult } from "./types";

/** Część sfery zajęta przez płaty (reszta to przerwy między nimi). */
const FILL = 0.88;
const GAP = 0.04;
const RELAX_STEPS = 200;
const RELAX_RATE = 0.25;
/** Głębia kuli: promień punktu w [1 − JITTER, 1]. */
const JITTER = 0.12;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const HILBERT_N = 256;

type V3 = [number, number, number];
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** `count` punktów spirali Fibonacciego na sferze jednostkowej. */
function fibonacciSphere(count: number): V3[] {
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    return [Math.cos(i * GOLDEN) * r, y, Math.sin(i * GOLDEN) * r] as V3;
  });
}

/** Środki płatów: start ze spirali, potem odpychanie par bliższych niż suma promieni czap + przerwa. */
function placeCenters(radii: number[]): V3[] {
  const order = radii.map((r, i) => [r, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const start = fibonacciSphere(radii.length);
  const centers: V3[] = new Array(radii.length);
  order.forEach(([, i], k) => (centers[i] = start[k]));
  for (let step = 0; step < RELAX_STEPS; step += 1) {
    const move: V3[] = centers.map(() => [0, 0, 0]);
    for (let i = 0; i < centers.length; i += 1)
      for (let j = i + 1; j < centers.length; j += 1) {
        const d = Math.acos(Math.max(-1, Math.min(1, dot(centers[i], centers[j]))));
        const want = radii[i] + radii[j] + GAP;
        if (d >= want) continue;
        const push = ((want - d) / 2) * RELAX_RATE;
        const dir = norm([
          centers[i][0] - centers[j][0],
          centers[i][1] - centers[j][1],
          centers[i][2] - centers[j][2],
        ]);
        for (let k = 0; k < 3; k += 1) {
          move[i][k] += dir[k] * push;
          move[j][k] -= dir[k] * push;
        }
      }
    for (let i = 0; i < centers.length; i += 1)
      centers[i] = norm([
        centers[i][0] + move[i][0],
        centers[i][1] + move[i][1],
        centers[i][2] + move[i][2],
      ]);
  }
  return centers;
}

/** Baza styczna (u, v) w punkcie `c` sfery. */
function tangentBasis(c: V3): [V3, V3] {
  const helper: V3 = Math.abs(c[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(helper, c));
  return [u, cross(c, u)];
}

/** O5: płaty kategorii na kuli, podobne notatki obok siebie, deterministycznie. */
export function sphereLayout(g: OrbGraph): LayoutResult {
  const n = g.ids.length;
  const k = g.clusters.length;
  const total = Math.max(1, n);
  const members: number[][] = Array.from({ length: k }, () => []);
  for (let i = 0; i < n; i += 1) members[g.clusterOf[i]].push(i);

  const radii = members.map(
    (m) => 2 * Math.asin(Math.min(1, Math.sqrt((FILL * m.length) / total)))
  );
  const centers = placeCenters(radii);
  const positions = new Float32Array(n * 3);

  members.forEach((list, c) => {
    if (list.length === 0) return;
    const theta = radii[c];
    const [u, v] = tangentBasis(centers[c]);
    const m = list.length;
    const slots = Array.from({ length: m }, (_, s) => {
      const r = theta * Math.sqrt((s + 0.5) / m);
      const phi = s * GOLDEN;
      const x = r * Math.cos(phi);
      const y = r * Math.sin(phi);
      const hx = Math.min(HILBERT_N - 1, Math.floor(((x / theta + 1) / 2) * HILBERT_N));
      const hy = Math.min(HILBERT_N - 1, Math.floor(((y / theta + 1) / 2) * HILBERT_N));
      return { r, phi, h: hilbertIndex(HILBERT_N, hx, hy), s };
    });
    slots.sort((a, b) => a.h - b.h || a.s - b.s);
    const ordered = similarityOrder(list, g.features);
    ordered.forEach((node, q) => {
      const { r, phi } = slots[q];
      const t: V3 = [
        Math.cos(phi) * u[0] + Math.sin(phi) * v[0],
        Math.cos(phi) * u[1] + Math.sin(phi) * v[1],
        Math.cos(phi) * u[2] + Math.sin(phi) * v[2],
      ];
      const dir = norm([
        Math.cos(r) * centers[c][0] + Math.sin(r) * t[0],
        Math.cos(r) * centers[c][1] + Math.sin(r) * t[1],
        Math.cos(r) * centers[c][2] + Math.sin(r) * t[2],
      ]);
      const radius = 1 - ((hashString(g.ids[node]) % 1000) / 1000) * JITTER;
      positions.set([dir[0] * radius, dir[1] * radius, dir[2] * radius], node * 3);
    });
  });

  return {
    positions,
    centers: Float32Array.from(centers.flat()),
    radii: Float32Array.from(radii),
  };
}
