// @vitest-environment node
import { describe, expect, it } from "vitest";
import { force2dLayout } from "@/src/features/map/orb/layouts/force2d";
import { makeMockGraph } from "@/src/features/map/orb/mockGraph";
import { toOrbGraph } from "@/src/features/map/orb/model";
import { describeCore } from "./coreCases";

describeCore("force2dLayout", force2dLayout);

describe("force2dLayout na mocku 1000", () => {
  const g = toOrbGraph(makeMockGraph(1000, 1));
  const r = force2dLayout(g);
  const n = g.ids.length;

  it("jest deterministyczny i płaski", () => {
    expect(force2dLayout(g)).toEqual(r);
    for (let i = 0; i < n; i += 1) expect(r.positions[i * 3 + 2]).toBe(0);
  });

  it("notatki leżą bliżej środka własnego klastra niż cudzych", () => {
    let own = 0;
    let other = 0;
    let otherCount = 0;
    for (let i = 0; i < n; i += 1) {
      const x = r.positions[i * 3];
      const y = r.positions[i * 3 + 1];
      for (let c = 0; c < g.clusters.length; c += 1) {
        const d = Math.hypot(x - r.centers[c * 3], y - r.centers[c * 3 + 1]);
        if (c === g.clusterOf[i]) own += d;
        else {
          other += d;
          otherCount += 1;
        }
      }
    }
    expect(own / n).toBeLessThan(other / otherCount);
  });

  it("mieści się w kole o promieniu 1 i zachowuje promienie notatek z circle", () => {
    for (let i = 0; i < n; i += 1) {
      expect(Math.hypot(r.positions[i * 3], r.positions[i * 3 + 1])).toBeLessThanOrEqual(1 + 1e-6);
    }
    expect(r.nodeRadii?.length).toBe(n);
  });
});
