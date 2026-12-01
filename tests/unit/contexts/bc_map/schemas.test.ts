import { describe, expect, it } from "vitest";
import type { Agent, MapBrain, MapGraph } from "@/contexts/bc_map/models";
import { composeGraph } from "@/contexts/bc_map/services";
import {
  MapAgentsDtoSchema,
  MapBrainBodyDtoSchema,
  MapGraphDtoSchema,
  MapNoteDtoSchema,
  MapNoteQuerySchema,
  toAgentsDto,
  toBrainBodyDto,
  toGraphDto,
  toNoteDto,
} from "@/contexts/bc_map/schemas";

const graph: MapGraph = {
  clusters: [
    {
      id: "nexus",
      label: "NEXUS",
      group: "projects",
      size: 1,
      projectId: "nexus",
      owner: "personal",
    },
    { id: "skille", label: "Skille", group: "skills", size: 0, soon: true },
  ],
  nodes: [
    {
      id: "Projects/nexus/nexus",
      label: "NEXUS",
      cluster: "nexus",
      links: 2,
      categories: [],
      words: 10,
    },
  ],
  edges: [{ from: "Knowledge/a", to: "nexus", weight: 1, type: "project" }],
  clusterEdges: [{ from: "knowledge:tools", to: "nexus", weight: 3 }],
  tiles: { neurons: { total: 1, knowledge: 0, ai2030: 0, projects: 1 }, dependencies: 1 },
  tools: [{ id: "r1", label: "Supabase", url: "https://supabase.com/" }],
  skills: [],
  warnings: ["w"],
};

describe("toGraphDto", () => {
  it("daje DTO zgodne ze schematem, z kaflem blokerów = null (D12)", () => {
    const dto = toGraphDto(graph);
    expect(dto.tiles.blockers).toBeNull();
    expect(MapGraphDtoSchema.safeParse(dto).success).toBe(true);
  });

  it("kopiuje skupiska bez pustych pól opcjonalnych i niczego spoza schematu", () => {
    // Zmienna, nie literał: nadmiarowe pole `cwd` nie jest błędem typu, a test sprawdza jego odrzucenie.
    const nodeWithCwd = { ...graph.nodes[0], cwd: "/home/u/x" };
    const dto = toGraphDto({ ...graph, nodes: [nodeWithCwd] });
    expect(JSON.stringify(dto)).not.toContain("/home/u");
    expect(dto.clusters[1]).toEqual({
      id: "skille",
      label: "Skille",
      group: "skills",
      size: 0,
      soon: true,
    });
    expect(dto.clusters[1]).not.toHaveProperty("projectId");
    expect(MapGraphDtoSchema.safeParse(dto).success).toBe(true);
  });
});

describe("toAgentsDto", () => {
  it("kopiuje tylko znane pola: nawet obce pole cwd nie przechodzi", () => {
    const leaky = { address: "t1", label: "x", state: "live", cwd: "/home/u/secret" } as Agent;
    const dto = toAgentsDto({ available: true, agents: [leaky] });
    expect(JSON.stringify(dto)).not.toContain("secret");
    expect(MapAgentsDtoSchema.safeParse(dto).success).toBe(true);
  });
});

describe("nowa mapa: pola węzła, narzędzia, podgląd notatki", () => {
  it("toGraphDto kopiuje categories, words, type tylko gdy jest, i tools", () => {
    const dto = toGraphDto({
      ...graph,
      nodes: [
        { ...graph.nodes[0], categories: ["a", "b"], type: "tool" },
        { ...graph.nodes[0], id: "x" },
      ],
    });
    expect(dto.nodes[0]).toMatchObject({ categories: ["a", "b"], type: "tool", words: 10 });
    expect(dto.nodes[1]).not.toHaveProperty("type");
    expect(dto.tools).toEqual([{ id: "r1", label: "Supabase", url: "https://supabase.com/" }]);
    expect(MapGraphDtoSchema.safeParse(dto).success).toBe(true);
  });

  it("MapNoteQuerySchema: id niepusty po trim, ≤ 300 znaków", () => {
    expect(MapNoteQuerySchema.safeParse({ id: "Knowledge/a" }).success).toBe(true);
    expect(MapNoteQuerySchema.safeParse({ id: "  " }).success).toBe(false);
    expect(MapNoteQuerySchema.safeParse({ id: "x".repeat(301) }).success).toBe(false);
  });

  it("toNoteDto: hidden tylko gdy jest", () => {
    expect(toNoteDto({ id: "a", excerpt: "t", body: "t" })).toEqual({
      id: "a",
      excerpt: "t",
      body: "t",
    });
    const hidden = toNoteDto({ id: "b", excerpt: null, body: null, hidden: "work" });
    expect(hidden).toEqual({ id: "b", excerpt: null, body: null, hidden: "work" });
    expect(MapNoteDtoSchema.safeParse(hidden).success).toBe(true);
  });
});

describe("DTO skilli", () => {
  it("niesie grupy bez body/templates/description i przechodzi schemat", () => {
    const g = composeGraph(
      [{ id: "nexus", name: "NEXUS", localPath: "/tmp/n", owner: "personal" }],
      { sharedSections: [], notes: [], warnings: [] },
      [],
      [{ slug: "a", name: "A", summary: "s", category: "git", deployed: [{ project: "nexus" }] }]
    );
    const dto = toGraphDto(g);
    expect(dto.skills).toEqual([
      {
        id: "skill:git",
        label: "git",
        skills: [{ slug: "a", name: "A", summary: "s", projects: ["nexus"] }],
        projects: [{ id: "nexus", weight: 1 }],
      },
    ]);
    expect(MapGraphDtoSchema.parse(dto).skills).toEqual(dto.skills);
  });
});

describe("DTO mózgu", () => {
  const brain: MapBrain = {
    path: "NEXUS/CLAUDE.global.md",
    links: [
      { kind: "project", id: "nexus" },
      { kind: "skill", slug: "a", groupId: "skill:git" },
      { kind: "note", id: "Knowledge/a" },
      { kind: "leaf", label: "docs/x.md" },
    ],
  };

  it("graf bez pola brain przechodzi schemat, a DTO nie ma klucza brain", () => {
    const dto = toGraphDto(graph);
    expect("brain" in dto).toBe(false);
    expect(MapGraphDtoSchema.safeParse(dto).success).toBe(true);
  });

  it("brain: null przechodzi schemat i zostaje w DTO", () => {
    const dto = toGraphDto({ ...graph, brain: null });
    expect(dto.brain).toBeNull();
    expect(MapGraphDtoSchema.safeParse(dto).success).toBe(true);
  });

  it("odrzuca ścieżkę inną niż stała etykieta", () => {
    const dto = { ...toGraphDto(graph), brain: { path: "/home/u/x", links: [] } };
    expect(MapGraphDtoSchema.safeParse(dto).success).toBe(false);
  });

  it("toGraphDto zachowuje linki wszystkich czterech rodzajów", () => {
    const dto = toGraphDto({ ...graph, brain });
    expect(dto.brain).toEqual(brain);
    expect(MapGraphDtoSchema.safeParse(dto).success).toBe(true);
  });

  it("toBrainBodyDto niesie samo body i przechodzi schemat", () => {
    const dto = toBrainBodyDto({ body: "T" });
    expect(dto).toEqual({ body: "T" });
    expect(MapBrainBodyDtoSchema.safeParse(dto).success).toBe(true);
  });
});
