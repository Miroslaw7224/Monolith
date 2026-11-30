import { describe, expect, it } from "vitest";
import { arcBrightness, groupArcs, projectSkillArcs } from "@/src/features/map/orb/skillArcs";
import type { MapSkillGroupDto } from "@/contexts/bc_map/schemas";

const G = (id: string, projects: [string, number][]): MapSkillGroupDto => ({
  id,
  label: id,
  skills: [],
  projects: projects.map(([pid, weight]) => ({ id: pid, weight })),
});
const groups = [
  G("skill:testy", [
    ["monolith", 4],
    ["nexus", 1],
  ]),
  G("skill:git", [["nexus", 2]]),
];

describe("skillArcs", () => {
  it("jasność 0,45 + 0,55·w/max", () => {
    expect(arcBrightness(4, 4)).toBeCloseTo(1);
    expect(arcBrightness(2, 4)).toBeCloseTo(0.725);
    expect(arcBrightness(0, 0)).toBeCloseTo(1);
  });
  it("łuki kategorii do projektów z jasnością względem max w grupie", () => {
    expect(groupArcs(groups, "skill:testy")).toEqual([
      { id: "monolith", brightness: 1 },
      { id: "nexus", brightness: expect.closeTo(0.5875, 5) },
    ]);
    expect(groupArcs(groups, "brak")).toEqual([]);
  });
  it("kategorie projektu z jasnością względem max w projekcie", () => {
    expect(projectSkillArcs(groups, "nexus")).toEqual([
      { id: "skill:testy", brightness: expect.closeTo(0.725, 5) },
      { id: "skill:git", brightness: 1 },
    ]);
    expect(projectSkillArcs(groups, "ghost")).toEqual([]);
  });
});
