import { describe, expect, it } from "vitest";
import type { MapGraphDto } from "@/contexts/bc_map/schemas";
import { buildMapTiles } from "@/src/features/map/mapTiles";

const graph: MapGraphDto = {
  clusters: [],
  nodes: [],
  edges: [],
  clusterEdges: [],
  tiles: {
    neurons: { total: 330, knowledge: 300, ai2030: 20, projects: 10 },
    dependencies: 12,
    blockers: null,
  },
  tools: [],
  warnings: [],
};

describe("buildMapTiles", () => {
  it("cztery kafle z realnymi liczbami; blokery to „—”", () => {
    const tiles = buildMapTiles(graph, { available: true, count: 3 });
    expect(tiles.map((t) => [t.id, t.value])).toEqual([
      ["neurons", "330"],
      ["deps", "12"],
      ["blockers", "—"],
      ["agents", "3"],
    ]);
    expect(tiles[0].meta).toContain("300 Wiedza");
  });

  it("niedostępny Herdr: kafel agentów to „—”", () => {
    const tiles = buildMapTiles(graph, { available: false, count: 0 });
    expect(tiles[3].value).toBe("—");
    expect(tiles[3].meta).toMatch(/niedostępny/);
  });

  it("etykiety i meta po angielsku", () => {
    const tiles = buildMapTiles(graph, { available: false, count: 0 }, "en");
    expect(tiles.map((t) => t.label)).toEqual([
      "NEXUS neurons",
      "Dependencies",
      "Active blockers",
      "Live agents",
    ]);
    expect(tiles[3].meta).toBe("Herdr unavailable");
  });
});
