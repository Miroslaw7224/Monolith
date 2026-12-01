import {
  forceCollide,
  forceLink,
  forceSimulation,
  forceX,
  forceY,
  type SimulationNodeDatum,
} from "d3-force";
import type { OrbGraph } from "../model";
import { rng } from "../random";
import { coreShift } from "./core";
import { pack2dLayout } from "./pack2d";
import { splitSkills } from "./skills";
import type { LayoutResult } from "./types";

type Node = SimulationNodeDatum & { i: number; c: number; r: number };

/** Mało ticków wystarcza, bo start z circle packingu jest już bez nakładania. */
const TICKS = 150;
/** Rozsunięcie środków kategorii względem circle packingu: klastry mają przerwy między sobą. */
const SPREAD = 1.25;

/**
 * Force-directed z klastrowaniem (O-2D „Force”): start z circle packingu, przyciąganie do środka kategorii, kolizje,
 * słabe sprężyny po linkach (bez odpychania wszystkich par: kolizje wystarczą, a odpychanie kosztowało ~1 s na 1000). Stała liczba ticków, bez animacji symulacji; wynik przeskalowany do koła o promieniu 1.
 */
export function force2dLayout(g: OrbGraph): LayoutResult {
  const base = pack2dLayout(g);
  const n = g.ids.length;
  const k = g.clusters.length;
  // Skille jako klaster `k` z węzłami `n…n+m−1` (bez linków), na końcu wydzielane do `skills`.
  const sk = base.skills;
  const m = sk ? sk.radii.length : 0;
  const total = n + m;
  const nodeRadii = new Float32Array(total);
  nodeRadii.set(base.nodeRadii ?? new Float32Array(n).fill(0.01));
  const start = new Float32Array(total * 3);
  start.set(base.positions);
  const target = new Float32Array((k + (m > 0 ? 1 : 0)) * 3);
  target.set(base.centers.map((v) => v * SPREAD));
  if (sk) {
    nodeRadii.set(sk.radii, n);
    start.set(sk.positions, n * 3);
    target.set([sk.center[0] * SPREAD, sk.center[1] * SPREAD, 0], k * 3);
  }
  const nodes: Node[] = Array.from({ length: total }, (_, i) => ({
    i,
    c: i < n ? g.clusterOf[i] : k,
    r: nodeRadii[i],
    x: start[i * 3] * SPREAD,
    y: start[i * 3 + 1] * SPREAD,
  }));
  const links: { source: number; target: number }[] = [];
  g.neighbors.forEach((list, i) => {
    for (const j of list) if (i < j) links.push({ source: i, target: j });
  });

  const sim = forceSimulation<Node>(nodes)
    .randomSource(rng(1))
    .alphaDecay(1 - Math.pow(0.001, 1 / TICKS))
    .force(
      "collide",
      forceCollide<Node>((d) => d.r + 0.003)
    )
    .force(
      "link",
      forceLink<Node, { source: number; target: number }>(links)
        .id((d) => d.i)
        .strength((l) =>
          g.clusterOf[l.source as number] === g.clusterOf[l.target as number] ? 0.03 : 0.004
        )
        .distance(0.06)
    )
    .force("x", forceX<Node>((d) => target[d.c * 3]).strength(0.12))
    .force("y", forceY<Node>((d) => target[d.c * 3 + 1]).strength(0.12))
    .stop();
  for (let t = 0; t < TICKS; t += 1) sim.tick();

  let extent = 0;
  for (const d of nodes) extent = Math.max(extent, Math.hypot(d.x ?? 0, d.y ?? 0) + d.r);
  const scale = extent > 0 ? 1 / extent : 1;

  const positions = new Float32Array(total * 3);
  const scaledRadii = nodeRadii.map((r) => r * scale);
  for (const d of nodes) positions.set([(d.x ?? 0) * scale, (d.y ?? 0) * scale, 0], d.i * 3);
  if (g.brain) withCore(positions, scaledRadii);

  const clusterCount = target.length / 3;
  const centers = new Float32Array(clusterCount * 3);
  const radii = new Float32Array(clusterCount);
  const counts = new Float32Array(clusterCount);
  for (const d of nodes) {
    centers[d.c * 3] += positions[d.i * 3];
    centers[d.c * 3 + 1] += positions[d.i * 3 + 1];
    counts[d.c] += 1;
  }
  for (let c = 0; c < counts.length; c += 1) {
    if (counts[c] > 0) {
      centers[c * 3] /= counts[c];
      centers[c * 3 + 1] /= counts[c];
    }
  }
  for (const d of nodes) {
    const x = positions[d.i * 3];
    const y = positions[d.i * 3 + 1];
    const dist = Math.hypot(x - centers[d.c * 3], y - centers[d.c * 3 + 1]) + scaledRadii[d.i];
    radii[d.c] = Math.max(radii[d.c], dist);
  }
  const result = splitSkills(n, k, { positions, centers, radii, nodeRadii: scaledRadii });
  // Force rysuje kategorie bez bąbli: skille też.
  if (result.skills) result.skills.bubble = false;
  return result;
}

/** B12: każda notatka rozsunięta od środka osobno (kolizje zostają), całość z powrotem w kole 1. */
function withCore(positions: Float32Array, nodeRadii: Float32Array): void {
  const n = nodeRadii.length;
  const cx = new Float32Array(n);
  const cy = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    cx[i] = positions[i * 3];
    cy[i] = positions[i * 3 + 1];
  }
  const { dx, dy, scale } = coreShift(cx, cy, nodeRadii);
  for (let i = 0; i < n; i += 1) {
    positions[i * 3] = (cx[i] + dx[i]) * scale;
    positions[i * 3 + 1] = (cy[i] + dy[i]) * scale;
    nodeRadii[i] *= scale;
  }
}
