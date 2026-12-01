// @vitest-environment node
import { describe, expect, it } from "vitest";
import { pack2dLayout } from "@/src/features/map/orb/layouts/pack2d";
import { makeMockGraph } from "@/src/features/map/orb/mockGraph";
import { toOrbGraph } from "@/src/features/map/orb/model";
import { describeCore } from "./coreCases";

describeCore("pack2dLayout", pack2dLayout);

describe("pack2dLayout na mocku 1000", () => {
  const g = toOrbGraph(makeMockGraph(1000, 1));
  const r = pack2dLayout(g);
  const n = g.ids.length;
  const nr = r.nodeRadii as Float32Array;
  const x = (i: number) => r.positions[i * 3];
  const y = (i: number) => r.positions[i * 3 + 1];

  it("płaszczyzna z = 0 i promienie notatek dodatnie", () => {
    for (let i = 0; i < n; i += 1) {
      expect(r.positions[i * 3 + 2]).toBe(0);
      expect(nr[i]).toBeGreaterThan(0);
    }
  });

  it("bąble notatek nie nachodzą na siebie", () => {
    for (let i = 0; i < n; i += 1)
      for (let j = i + 1; j < n; j += 1) {
        expect(Math.hypot(x(i) - x(j), y(i) - y(j))).toBeGreaterThanOrEqual(nr[i] + nr[j] - 1e-6);
      }
  });

  it("każda notatka mieści się w bąblu swojej kategorii", () => {
    for (let i = 0; i < n; i += 1) {
      const c = g.clusterOf[i];
      const d = Math.hypot(x(i) - r.centers[c * 3], y(i) - r.centers[c * 3 + 1]);
      expect(d + nr[i]).toBeLessThanOrEqual(r.radii[c] + 1e-6);
    }
  });

  it("całość w kole o promieniu 1 wokół (0, 0)", () => {
    for (let c = 0; c < g.clusters.length; c += 1) {
      expect(Math.hypot(r.centers[c * 3], r.centers[c * 3 + 1]) + r.radii[c]).toBeLessThanOrEqual(
        1 + 1e-6
      );
    }
  });

  it("jest deterministyczny", () => {
    expect(pack2dLayout(g)).toEqual(r);
  });
});
