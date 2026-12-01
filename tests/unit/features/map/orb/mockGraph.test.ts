// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MapGraphDtoSchema } from "@/contexts/bc_map/schemas";
import { makeMockGraph, mockExcerpt } from "@/src/features/map/orb/mockGraph";

describe("makeMockGraph", () => {
  const g = makeMockGraph(1000, 1);

  it("przechodzi schemat DTO i ma dokładnie n węzłów", () => {
    expect(() => MapGraphDtoSchema.parse(g)).not.toThrow();
    expect(g.nodes).toHaveLength(1000);
  });

  it("jest deterministyczny dla seeda", () => {
    expect(makeMockGraph(1000, 1)).toEqual(g);
    expect(makeMockGraph(1000, 2)).not.toEqual(g);
  });

  it("ma 14 kategorii Wiedzy, 8 projektów, AI-2030, Skille i 6 narzędzi", () => {
    const by = (group: string) => g.clusters.filter((c) => c.group === group).length;
    expect(by("knowledge")).toBe(14);
    expect(by("projects")).toBe(8);
    expect(by("ai2030")).toBe(1);
    expect(by("skills")).toBe(1);
    expect(g.skills).toHaveLength(9);
    expect(g.tools).toHaveLength(6);
    expect(g.tools.every((t) => t.url.startsWith("https://"))).toBe(true);
  });

  it("pierwsza kategoria węzła Wiedzy odpowiada jego skupisku", () => {
    for (const n of g.nodes.filter((x) => x.cluster.startsWith("knowledge:"))) {
      expect(`knowledge:${n.categories[0]}`).toBe(n.cluster);
    }
  });

  it("krawędzie link mają from < to i nie dublują się; liczniki links zgadzają się", () => {
    const links = g.edges.filter((e) => e.type === "link");
    expect(links.every((e) => e.from < e.to)).toBe(true);
    expect(new Set(links.map((e) => `${e.from}|${e.to}`)).size).toBe(links.length);
    const deg = new Map<string, number>();
    for (const e of links) {
      deg.set(e.from, (deg.get(e.from) ?? 0) + 1);
      deg.set(e.to, (deg.get(e.to) ?? 0) + 1);
    }
    for (const n of g.nodes) expect(n.links).toBe(deg.get(n.id) ?? 0);
    expect(links.length).toBeGreaterThan(1000);
  });

  it("rozmiar skupiska = liczba jego węzłów", () => {
    for (const c of g.clusters) {
      expect(c.size).toBe(g.nodes.filter((n) => n.cluster === c.id).length);
    }
  });
});

describe("mockExcerpt", () => {
  it("niepusty i stały", () => {
    expect(mockExcerpt("x").length).toBeGreaterThan(20);
    expect(mockExcerpt("x")).toBe(mockExcerpt("x"));
  });
});

describe("makeMockGraph: mózg", () => {
  it("bez opcji brak klucza brain", () => {
    expect("brain" in makeMockGraph(50, 1)).toBe(false);
  });

  it("z brain: przechodzi schemat, linki wskazują istniejące cele", () => {
    const g = makeMockGraph(1000, 1, { brain: true });
    expect(() => MapGraphDtoSchema.parse(g)).not.toThrow();
    const links = g.brain?.links ?? [];
    const projects = new Set(g.clusters.map((c) => c.projectId).filter(Boolean));
    const groups = new Set((g.skills ?? []).map((s) => s.id));
    const nodes = new Set(g.nodes.map((n) => n.id));
    expect(links.filter((l) => l.kind === "project")).toHaveLength(2);
    expect(links.filter((l) => l.kind === "note")).toHaveLength(3);
    expect(links.filter((l) => l.kind === "leaf")).toHaveLength(5);
    const dangling = links.filter(
      (l) =>
        (l.kind === "project" && !projects.has(l.id)) ||
        (l.kind === "skill" && !groups.has(l.groupId)) ||
        (l.kind === "note" && !nodes.has(l.id))
    );
    expect(dangling).toEqual([]);
  });
});
