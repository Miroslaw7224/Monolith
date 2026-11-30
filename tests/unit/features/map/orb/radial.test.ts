// @vitest-environment node
import { describe, expect, it } from "vitest";
import { radialLayout } from "@/src/features/map/orb/layouts/radial";
import { makeMockGraph } from "@/src/features/map/orb/mockGraph";
import { toOrbGraph } from "@/src/features/map/orb/model";

/** Kąt liczony od początku układu (90°), w [0, 2π): sektory idą kolejno bez przejścia przez 0. */
const angleOf = (x: number, y: number) => {
  const a = Math.atan2(y, x) - Math.PI / 2;
  return ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
};

describe("radialLayout (Rings) na mocku 1000", () => {
  const g = toOrbGraph(makeMockGraph(1000, 1));
  const r = radialLayout(g);
  const n = g.ids.length;
  const pos = (i: number) => [r.positions[i * 3], r.positions[i * 3 + 1]] as const;

  it("deterministyczny, płaski, w kole o promieniu 1, z pustym rdzeniem", () => {
    expect(radialLayout(g)).toEqual(r);
    for (let i = 0; i < n; i += 1) {
      const [x, y] = pos(i);
      expect(r.positions[i * 3 + 2]).toBe(0);
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(1 + 1e-6);
      expect(Math.hypot(x, y)).toBeGreaterThan(0.15);
    }
  });

  it("każda kategoria zajmuje własny sektor kątowy (sektory się nie przeplatają)", () => {
    const ranges = g.clusters.map(() => ({ min: Infinity, max: -Infinity }));
    for (let i = 0; i < n; i += 1) {
      const [x, y] = pos(i);
      const a = angleOf(x, y);
      const c = g.clusterOf[i];
      ranges[c].min = Math.min(ranges[c].min, a);
      ranges[c].max = Math.max(ranges[c].max, a);
    }
    const sorted = ranges.filter((x) => x.min <= x.max).sort((p, q) => p.min - q.min);
    for (let k = 1; k < sorted.length; k += 1) {
      expect(sorted[k].min).toBeGreaterThan(sorted[k - 1].max);
    }
  });

  it("kropki nie nachodzą na siebie", () => {
    const nr = r.nodeRadii as Float32Array;
    for (let i = 0; i < n; i += 1)
      for (let j = i + 1; j < n; j += 1) {
        const [xi, yi] = pos(i);
        const [xj, yj] = pos(j);
        expect(Math.hypot(xi - xj, yi - yj)).toBeGreaterThanOrEqual(nr[i] + nr[j] - 1e-6);
      }
  });
});
