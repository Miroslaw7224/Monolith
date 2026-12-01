import { hierarchy, pack } from "d3-hierarchy";
import type { OrbGraph } from "../model";
import { coreShift } from "./core";
import { similarityOrder } from "./order";
import { skillCount, splitSkills } from "./skills";
import type { LayoutResult } from "./types";

type Datum = { i?: number; c?: number; children?: Datum[]; value?: number };

/** Kropka skilla waży tyle, co mediana notatek (rozmiar jak inne punkty). */
function medianSize(size: Float32Array): number {
  if (size.length === 0) return 1;
  const sorted = Array.from(size).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Odstępy: między bąblami kategorii większe niż między notatkami w bąblu. */
const PAD_CLUSTERS = 0.02;
const PAD_NOTES = 0.003;

/**
 * Circle packing (O-2D „Circle”): korzeń → kategoria → notatka, wartość notatki = size². Mieści się w kole o promieniu 1
 * wokół (0, 0). Notatki w bąblu w kolejności podobieństwa (jak w płacie kuli). Skille to dodatkowy bąbel (klaster `k`,
 * węzły `n…n+m−1`), na końcu wydzielany do `skills`.
 */
export function pack2dLayout(g: OrbGraph): LayoutResult {
  const n = g.ids.length;
  const k = g.clusters.length;
  const m = skillCount(g);
  const total = n + m;
  const clusterCount = k + (m > 0 ? 1 : 0);
  const clusterOf = new Uint16Array(total);
  clusterOf.set(g.clusterOf);
  clusterOf.fill(k, n);
  const members: number[][] = g.clusters.map(() => []);
  for (let i = 0; i < n; i += 1) members[g.clusterOf[i]].push(i);
  const children: Datum[] = members.map((list, c) => ({
    c,
    children: similarityOrder(list, g.features).map((i) => ({ i, value: g.size[i] ** 2 })),
  }));
  const skillValue = medianSize(g.size) ** 2;
  if (m > 0) {
    children.push({
      c: k,
      children: Array.from({ length: m }, (_, s) => ({ i: n + s, value: skillValue })),
    });
  }
  const root: Datum = { children };
  const h = hierarchy<Datum>(root)
    .sum((d) => d.value ?? 0)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const packed = pack<Datum>()
    .size([2, 2])
    .padding((d) => (d.depth === 0 ? PAD_CLUSTERS : PAD_NOTES))(h);

  const positions = new Float32Array(total * 3);
  const nodeRadii = new Float32Array(total);
  const centers = new Float32Array(clusterCount * 3);
  const radii = new Float32Array(clusterCount);
  for (const node of packed.descendants()) {
    if (node.data.i !== undefined) {
      positions.set([node.x - 1, 1 - node.y, 0], node.data.i * 3);
      nodeRadii[node.data.i] = node.r;
    } else if (node.data.c !== undefined) {
      centers.set([node.x - 1, 1 - node.y, 0], node.data.c * 3);
      radii[node.data.c] = node.r;
    }
  }
  if (g.brain) withCore(clusterOf, positions, centers, radii, nodeRadii);
  return splitSkills(n, k, { positions, centers, radii, nodeRadii });
}

/** B12: bąble kategorii rozsunięte od środka (notatki razem ze swoim bąblem), całość z powrotem w kole 1. */
function withCore(
  clusterOf: Uint16Array,
  positions: Float32Array,
  centers: Float32Array,
  radii: Float32Array,
  nodeRadii: Float32Array
): void {
  const k = radii.length;
  const finite = (v: number) => (Number.isFinite(v) ? v : 0);
  const cx = new Float32Array(k);
  const cy = new Float32Array(k);
  for (let c = 0; c < k; c += 1) {
    cx[c] = finite(centers[c * 3]);
    cy[c] = finite(centers[c * 3 + 1]);
    radii[c] = finite(radii[c]);
  }
  const { dx, dy, scale } = coreShift(cx, cy, radii);
  for (let c = 0; c < k; c += 1) {
    centers[c * 3] = (cx[c] + dx[c]) * scale;
    centers[c * 3 + 1] = (cy[c] + dy[c]) * scale;
    radii[c] *= scale;
  }
  for (let i = 0; i < nodeRadii.length; i += 1) {
    const c = clusterOf[i];
    positions[i * 3] = (positions[i * 3] + dx[c]) * scale;
    positions[i * 3 + 1] = (positions[i * 3 + 1] + dy[c]) * scale;
    nodeRadii[i] *= scale;
  }
}
