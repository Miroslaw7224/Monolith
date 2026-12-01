// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { MapGraphDto } from "@/contexts/bc_map/schemas";
import { pointSize, toOrbGraph } from "@/src/features/map/orb/model";
import { colorOf } from "@/src/features/map/orb/palette";

const dto: MapGraphDto = {
  clusters: [
    {
      id: "nexus",
      label: "NEXUS",
      group: "projects",
      size: 1,
      projectId: "nexus",
      owner: "personal",
    },
    { id: "cg", label: "CG", group: "projects", size: 0, projectId: "cg", owner: "work" },
    { id: "knowledge:testing", label: "testing", group: "knowledge", size: 2 },
    { id: "ai-2030", label: "AI-2030", group: "ai2030", size: 1 },
    { id: "skille", label: "Skille", group: "skills", size: 0, soon: true },
  ],
  nodes: [
    { id: "AI-2030/x", label: "X", cluster: "ai-2030", links: 0, categories: [], words: 0 },
    {
      id: "Knowledge/a",
      label: "A",
      cluster: "knowledge:testing",
      links: 1,
      categories: ["testing", "databases"],
      type: "tool",
      words: 400,
    },
    {
      id: "Knowledge/b",
      label: "B",
      cluster: "knowledge:testing",
      links: 1,
      categories: ["testing"],
      words: 0,
    },
    {
      id: "Projects/nexus/index",
      label: "Index",
      cluster: "nexus",
      links: 0,
      categories: [],
      words: 5,
    },
  ],
  edges: [
    { from: "Knowledge/a", to: "Knowledge/b", weight: 1, type: "link" },
    { from: "Knowledge/a", to: "nexus", weight: 1, type: "project" },
  ],
  clusterEdges: [],
  tiles: {
    neurons: { total: 4, knowledge: 2, ai2030: 1, projects: 1 },
    dependencies: 0,
    blockers: null,
  },
  tools: [{ id: "r1", label: "Supabase", url: "https://supabase.com/" }],
  warnings: [],
};

describe("toOrbGraph", () => {
  const g = toOrbGraph(dto);

  it("skille: przepisane z DTO, bez pola → []", () => {
    expect(g.skills).toEqual([]);
    const skills = [
      {
        id: "skill:git",
        label: "git",
        skills: [{ slug: "a", name: "A", summary: "s", projects: ["nexus"] }],
        projects: [{ id: "nexus", weight: 1 }],
      },
    ];
    expect(toOrbGraph({ ...dto, skills }).skills).toEqual(skills);
  });

  it("na kuli tylko Wiedza i AI-2030, w kolejności id", () => {
    expect(g.ids).toEqual(["AI-2030/x", "Knowledge/a", "Knowledge/b"]);
    expect(g.index.get("Knowledge/b")).toBe(2);
    expect(g.clusters.map((c) => c.id)).toEqual(["knowledge:testing", "ai-2030"]);
    expect(Array.from(g.clusterOf)).toEqual([1, 0, 0]);
    expect(g.clusters[0]).toMatchObject({ label: "testing", color: colorOf("testing"), count: 2 });
    expect(g.clusters[1].color).toBe(colorOf("ai-2030"));
  });

  it("pliki projektów trafiają do projektu, z owner", () => {
    expect(g.projects).toEqual([
      { id: "cg", label: "CG", owner: "work", files: [] },
      {
        id: "nexus",
        label: "NEXUS",
        owner: "personal",
        files: [{ id: "Projects/nexus/index", label: "Index" }],
      },
    ]);
  });

  it("sąsiedzi w obie strony, projekty węzła, cechy", () => {
    expect(g.neighbors[1]).toEqual([2]);
    expect(g.neighbors[2]).toEqual([1]);
    expect(g.nodeProjects[1]).toEqual(["nexus"]);
    expect(g.features[1]).toEqual(["c:databases", "p:nexus", "n:Knowledge/b"]);
    expect(g.features[2]).toEqual(["n:Knowledge/a"]);
  });

  it("kolory rgb z palety, typ i kategoria do panelu", () => {
    expect(Array.from(g.colors.slice(3, 6)).map((v) => Math.round(v * 255))).toEqual([
      0xff, 0xd2, 0x3f,
    ]);
    expect(g.types[1]).toBe("tool");
    expect(g.categoryOf[1]).toBe("testing");
    expect(g.tools).toEqual(dto.tools);
  });
});

describe("pointSize (O10)", () => {
  it("1 dla pustej notatki, 4 po przycięciu, rośnie z linkami", () => {
    expect(pointSize(0, 0)).toBe(1);
    expect(pointSize(1023, 0)).toBe(4);
    expect(pointSize(3, 0)).toBeCloseTo(2.2, 5);
    expect(pointSize(0, 200)).toBeCloseTo(1.3, 5);
  });
});

describe("toOrbGraph: mózg", () => {
  it("bez pola brain → null", () => {
    expect(toOrbGraph(dto).brain).toBeNull();
  });

  it("z mózgiem → te same linki", () => {
    const brain = {
      path: "NEXUS/CLAUDE.global.md" as const,
      links: [{ kind: "leaf" as const, label: "AGENTS.md" }],
    };
    expect(toOrbGraph({ ...dto, brain }).brain).toEqual(brain);
  });
});
