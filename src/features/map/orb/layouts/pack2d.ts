import { hierarchy, pack } from "d3-hierarchy";
import type { OrbGraph } from "../model";
import { similarityOrder } from "./order";
import type { LayoutResult } from "./types";

type Datum = { i?: number; c?: number; children?: Datum[]; value?: number };

/** Odstępy: między bąblami kategorii większe niż między notatkami w bąblu. */
const PAD_CLUSTERS = 0.02;
const PAD_NOTES = 0.003;

/**
 * Circle packing (O-2D „Circle”): korzeń → kategoria → notatka, wartość notatki = size². Mieści się w kole o promieniu 1
 * wokół (0, 0). Notatki w bąblu w kolejności podobieństwa (jak w płacie kuli).
 */
export function pack2dLayout(g: OrbGraph): LayoutResult {
  const n = g.ids.length;
  const members: number[][] = g.clusters.map(() => []);
  for (let i = 0; i < n; i += 1) members[g.clusterOf[i]].push(i);
  const root: Datum = {
    children: members.map((list, c) => ({
      c,
      children: similarityOrder(list, g.features).map((i) => ({ i, value: g.size[i] ** 2 })),
    })),
  };
  const h = hierarchy<Datum>(root)
    .sum((d) => d.value ?? 0)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const packed = pack<Datum>()
    .size([2, 2])
    .padding((d) => (d.depth === 0 ? PAD_CLUSTERS : PAD_NOTES))(h);

  const positions = new Float32Array(n * 3);
  const nodeRadii = new Float32Array(n);
  const centers = new Float32Array(g.clusters.length * 3);
  const radii = new Float32Array(g.clusters.length);
  for (const node of packed.descendants()) {
    if (node.data.i !== undefined) {
      positions.set([node.x - 1, 1 - node.y, 0], node.data.i * 3);
      nodeRadii[node.data.i] = node.r;
    } else if (node.data.c !== undefined) {
      centers.set([node.x - 1, 1 - node.y, 0], node.data.c * 3);
      radii[node.data.c] = node.r;
    }
  }
  return { positions, centers, radii, nodeRadii };
}
