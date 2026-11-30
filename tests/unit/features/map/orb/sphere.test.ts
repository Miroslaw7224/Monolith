// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { MapGraphDto, MapNodeDto } from "@/contexts/bc_map/schemas";
import { sphereLayout } from "@/src/features/map/orb/layouts/sphere";
import { makeMockGraph } from "@/src/features/map/orb/mockGraph";
import { toOrbGraph } from "@/src/features/map/orb/model";

const vec = (a: Float32Array, i: number): [number, number, number] => [
  a[i * 3],
  a[i * 3 + 1],
  a[i * 3 + 2],
];
const len = (v: number[]) => Math.hypot(v[0], v[1], v[2]);
const angle = (a: number[], b: number[]) =>
  Math.acos(
    Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (len(a) * len(b))))
  );

describe("sphereLayout na mocku 1000", () => {
  const g = toOrbGraph(makeMockGraph(1000, 1));
  const r = sphereLayout(g);
  const n = g.ids.length;

  it("ma pozycję dla każdego węzła, promień w [0,88; 1]", () => {
    expect(r.positions).toHaveLength(3 * n);
    for (let i = 0; i < n; i += 1) {
      const l = len(vec(r.positions, i));
      expect(l).toBeGreaterThanOrEqual(0.88 - 1e-6);
      expect(l).toBeLessThanOrEqual(1 + 1e-6);
    }
  });

  it("jest deterministyczny", () => {
    expect(sphereLayout(g)).toEqual(r);
  });

  it("środki płatów są jednostkowe, po jednym na płat", () => {
    expect(r.centers).toHaveLength(3 * g.clusters.length);
    expect(r.radii).toHaveLength(g.clusters.length);
    for (let c = 0; c < g.clusters.length; c += 1) expect(len(vec(r.centers, c))).toBeCloseTo(1, 5);
  });

  it("punkty leżą blisko środka własnego płatu (płaty, nie rozsypka)", () => {
    let own = 0;
    let other = 0;
    let otherCount = 0;
    for (let i = 0; i < n; i += 1) {
      const p = vec(r.positions, i);
      for (let c = 0; c < g.clusters.length; c += 1) {
        const d = angle(p, vec(r.centers, c));
        if (c === g.clusterOf[i]) own += d;
        else {
          other += d;
          otherCount += 1;
        }
      }
    }
    expect(own / n).toBeLessThan(0.5 * (other / otherCount));
  });
});

describe("sphereLayout: podobne notatki obok siebie", () => {
  it("dwie notatki o identycznych cechach leżą bliżej niż średnia para w płacie", () => {
    const node = (id: string, cats: string[]): MapNodeDto => ({
      id,
      label: id,
      cluster: "knowledge:x",
      links: 0,
      categories: cats,
      words: 0,
    });
    const nodes = Array.from({ length: 40 }, (_, k) =>
      node(`Knowledge/n${String(k).padStart(2, "0")}`, ["x", `c${k}`, `d${k % 7}`])
    );
    nodes.push(node("Knowledge/twin-a", ["x", "bliźniak", "para"]));
    nodes.push(node("Knowledge/twin-b", ["x", "bliźniak", "para"]));
    const dto: MapGraphDto = {
      clusters: [{ id: "knowledge:x", label: "x", group: "knowledge", size: nodes.length }],
      nodes,
      edges: [],
      clusterEdges: [],
      tiles: {
        neurons: { total: 42, knowledge: 42, ai2030: 0, projects: 0 },
        dependencies: 0,
        blockers: null,
      },
      tools: [],
      warnings: [],
    };
    const g = toOrbGraph(dto);
    const r = sphereLayout(g);
    const a = g.index.get("Knowledge/twin-a") as number;
    const b = g.index.get("Knowledge/twin-b") as number;
    let sum = 0;
    let pairs = 0;
    for (let i = 0; i < g.ids.length; i += 1)
      for (let j = i + 1; j < g.ids.length; j += 1) {
        sum += angle(vec(r.positions, i), vec(r.positions, j));
        pairs += 1;
      }
    expect(angle(vec(r.positions, a), vec(r.positions, b))).toBeLessThan(sum / pairs);
  });
});
