// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { MapBrainDto } from "@/contexts/bc_map/schemas";
import { brainArcTargets, brainLeaves, brainNoteIndices } from "@/src/features/map/orb/brainLinks";

const brain: MapBrainDto = {
  path: "NEXUS/CLAUDE.global.md",
  links: [
    { kind: "project", id: "monolith" },
    { kind: "skill", slug: "a", groupId: "skill:x" },
    { kind: "skill", slug: "b", groupId: "skill:x" },
    { kind: "note", id: "N1" },
    { kind: "note", id: "brak" },
    { kind: "leaf", label: "AGENTS.md" },
  ],
};
const index = new Map([["N1", 4]]);

describe("brainLinks", () => {
  it("cele łuków: heksy projektów i kategorii (grupa raz), notatki z mapy", () => {
    expect(brainArcTargets({ brain, index })).toEqual([
      { kind: "hex", id: "monolith", ring: "projects" },
      { kind: "hex", id: "skill:x", ring: "skills" },
      { kind: "note", index: 4 },
    ]);
  });

  it("indeksy wskazanych notatek i liście", () => {
    expect(brainNoteIndices({ brain, index })).toEqual(new Set([4]));
    expect(brainLeaves({ brain })).toEqual(["AGENTS.md"]);
  });

  it("bez mózgu: puste", () => {
    expect(brainArcTargets({ brain: null, index })).toEqual([]);
    expect(brainNoteIndices({ brain: null, index })).toEqual(new Set());
    expect(brainLeaves({ brain: null })).toEqual([]);
  });
});
