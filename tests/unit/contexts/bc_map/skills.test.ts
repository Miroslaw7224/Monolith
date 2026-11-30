// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildSkillGroups, composeGraph } from "@/contexts/bc_map/services";
import type { MapSources, ProjectRef, SkillSource } from "@/contexts/bc_map/models";

const S = (slug: string, category: string | undefined, projects: string[]): SkillSource => ({
  slug,
  name: slug.toUpperCase(),
  summary: `o ${slug}`,
  ...(category !== undefined ? { category } : {}),
  deployed: projects.map((project) => ({ project })),
});
const KNOWN = new Set(["monolith", "tester-ai", "nexus"]);

describe("buildSkillGroups", () => {
  it("grupuje po kategorii, liczy wagi projektów, bez kategorii → inne", () => {
    const r = buildSkillGroups(
      [
        S("a", "testy", ["monolith"]),
        S("b", "testy", ["monolith", "tester-ai"]),
        S("c", undefined, ["nexus"]),
      ],
      KNOWN
    );
    expect(r.warnings).toEqual([]);
    expect(r.groups.map((g) => g.id)).toEqual(["skill:testy", "skill:inne"]);
    expect(r.groups[0]).toEqual({
      id: "skill:testy",
      label: "testy",
      skills: [
        { slug: "a", name: "A", summary: "o a", projects: ["monolith"] },
        { slug: "b", name: "B", summary: "o b", projects: ["monolith", "tester-ai"] },
      ],
      projects: [
        { id: "monolith", weight: 2 },
        { id: "tester-ai", weight: 1 },
      ],
    });
    expect(r.groups[1].projects).toEqual([{ id: "nexus", weight: 1 }]);
  });

  it("nieznany projekt: bez krawędzi, jedno ostrzeżenie na projekt", () => {
    const r = buildSkillGroups([S("d", "git", ["ghost"]), S("e", "git", ["ghost"])], KNOWN);
    expect(r.groups[0].projects).toEqual([]);
    expect(r.groups[0].skills[0].projects).toEqual([]);
    expect(r.warnings).toEqual(["Mapa: skille wdrożone w nieznanym projekcie „ghost” (pominięte)"]);
  });

  it("dwa wpisy deployed w tym samym projekcie liczą się raz", () => {
    const r = buildSkillGroups([S("a", "git", ["nexus", "nexus"])], KNOWN);
    expect(r.groups[0].projects).toEqual([{ id: "nexus", weight: 1 }]);
    expect(r.groups[0].skills[0].projects).toEqual(["nexus"]);
  });

  it("kolejność: liczba malejąco, remis po id, inne na końcu", () => {
    const r = buildSkillGroups(
      [
        S("x1", undefined, []),
        S("x2", undefined, []),
        S("x3", undefined, []),
        S("g1", "git", []),
        S("r1", "review", []),
        S("r2", "review", []),
        S("w1", "wiedza", []),
      ],
      KNOWN
    );
    expect(r.groups.map((g) => g.id)).toEqual([
      "skill:review",
      "skill:git",
      "skill:wiedza",
      "skill:inne",
    ]);
  });
});

const P = (id: string): ProjectRef => ({
  id,
  name: id,
  localPath: `/tmp/${id}`,
  owner: "personal",
});
const EMPTY: MapSources = { sharedSections: [], notes: [], warnings: [] };

describe("composeGraph ze skillami", () => {
  it("klaster Skille ma size = liczba skilli i brak soon; reszta grafu bez zmian", () => {
    const projects = [P("monolith"), P("nexus")];
    const skills = [S("a", "testy", ["monolith"]), S("b", "git", []), S("c", undefined, ["nexus"])];
    const without = composeGraph(projects, EMPTY);
    const g = composeGraph(projects, EMPTY, [], skills);
    expect(g.clusters.find((c) => c.id === "skille")).toEqual({
      id: "skille",
      label: "Skille",
      group: "skills",
      size: 3,
    });
    expect(g.skills.map((x) => x.id)).toEqual(["skill:git", "skill:testy", "skill:inne"]);
    expect(g.edges).toEqual(without.edges);
    expect(g.clusterEdges).toEqual(without.clusterEdges);
    expect(g.tiles).toEqual(without.tiles);
  });

  it("ostrzeżenia z grup trafiają do warnings", () => {
    const g = composeGraph([P("nexus")], EMPTY, [], [S("a", "git", ["ghost"])]);
    expect(g.warnings).toContain("Mapa: skille wdrożone w nieznanym projekcie „ghost” (pominięte)");
  });
});
