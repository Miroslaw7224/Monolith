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
import { coreShift, hasCore } from "./core";
import { pack2dLayout } from "./pack2d";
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
  const nodeRadii = base.nodeRadii ?? new Float32Array(n).fill(0.01);
  const target = base.centers.map((v) => v * SPREAD);
  const nodes: Node[] = Array.from({ length: n }, (_, i) => ({
    i,
    c: g.clusterOf[i],
    r: nodeRadii[i],
    x: base.positions[i * 3] * SPREAD,
    y: base.positions[i * 3 + 1] * SPREAD,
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
  for (let k = 0; k < TICKS; k += 1) sim.tick();

  let extent = 0;
  for (const d of nodes) extent = Math.max(extent, Math.hypot(d.x ?? 0, d.y ?? 0) + d.r);
  const scale = extent > 0 ? 1 / extent : 1;

  const positions = new Float32Array(n * 3);
  const scaledRadii = nodeRadii.map((r) => r * scale);
  for (const d of nodes) positions.set([(d.x ?? 0) * scale, (d.y ?? 0) * scale, 0], d.i * 3);
  if (hasCore(g)) withCore(positions, scaledRadii);

  const centers = new Float32Array(g.clusters.length * 3);
  const radii = new Float32Array(g.clusters.length);
  const counts = new Float32Array(g.clusters.length);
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
  return { positions, centers, radii, nodeRadii: scaledRadii };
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
