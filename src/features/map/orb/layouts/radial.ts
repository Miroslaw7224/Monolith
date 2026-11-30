import type { OrbGraph } from "../model";
import { similarityOrder } from "./order";
import type { LayoutResult } from "./types";

/** Promień pustego rdzenia w jednostkach odstępu między łukami (przed przeskalowaniem do koła o promieniu 1). */
const CORE_ROWS = 9;
/** Przerwa kątowa między sektorami, w radianach. */
const GAP = 0.05;
/** Szerokość sektora ∝ liczba^EXP: duże kategorie są szersze, ale też dłuższe (różne długości jak w wykresie biegunowym). */
const EXP = 0.6;
/** Promień kropki jako ułamek odstępu. */
const DOT = 0.3;

/**
 * Układ Rings (2D): kategoria = sektor kątowy, notatki w łukach od rdzenia na zewnątrz (podobne obok siebie).
 * Liczone w jednostkach odstępu `1`, potem przeskalowane tak, by najdłuższy sektor sięgał promienia 1.
 */
export function radialLayout(g: OrbGraph): LayoutResult {
  const n = g.ids.length;
  const k = g.clusters.length;
  const members: number[][] = g.clusters.map(() => []);
  for (let i = 0; i < n; i += 1) members[g.clusterOf[i]].push(i);

  const weights = members.map((m) => (m.length > 0 ? Math.pow(m.length, EXP) : 0));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const used = members.filter((m) => m.length > 0).length;
  const free = 2 * Math.PI - GAP * used;

  const raw = new Float32Array(n * 2);
  const outer = new Float32Array(k);
  const mid = new Float32Array(k);
  let start = Math.PI / 2;
  members.forEach((list, c) => {
    if (list.length === 0) return;
    const width = (weights[c] / total) * free;
    mid[c] = start + width / 2;
    const ordered = similarityOrder(list, g.features);
    let q = 0;
    let row = 0;
    while (q < ordered.length) {
      const radius = CORE_ROWS + row;
      const capacity = Math.max(1, Math.floor((width * radius) / 1));
      const take = Math.min(capacity, ordered.length - q);
      for (let s = 0; s < take; s += 1) {
        // Kropki rozłożone równo w łuku, środek łuku = środek sektora.
        const a = start + (width * (s + 0.5 + (capacity - take) / 2)) / capacity;
        raw.set([Math.cos(a) * radius, Math.sin(a) * radius], ordered[q + s] * 2);
      }
      q += take;
      outer[c] = radius;
      row += 1;
    }
    start += width + GAP;
  });

  const maxR = Math.max(CORE_ROWS, ...Array.from(outer)) + 0.5;
  const scale = 1 / maxR;
  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1)
    positions.set([raw[i * 2] * scale, raw[i * 2 + 1] * scale, 0], i * 3);
  const centers = new Float32Array(k * 3);
  const radii = new Float32Array(k);
  members.forEach((list, c) => {
    if (list.length === 0) return;
    // Etykieta sektora tuż za jego zewnętrznym łukiem.
    const r = (outer[c] + 1.6) * scale;
    centers.set([Math.cos(mid[c]) * r, Math.sin(mid[c]) * r, 0], c * 3);
    // Promień służy tu tylko widoczności etykiety (bąbli w Rings nie ma): minimum, żeby małe sektory też miały nazwę.
    radii[c] = Math.max(0.13, (outer[c] - CORE_ROWS + 1) * scale * 0.5);
  });
  return { positions, centers, radii, nodeRadii: new Float32Array(n).fill(DOT * scale) };
}
