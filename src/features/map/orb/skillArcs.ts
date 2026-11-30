import type { MapSkillGroupDto } from "@/contexts/bc_map/schemas";

export type SkillArc = { id: string; brightness: number };

/** S4: linie WebGL mają stałą grubość, więc waga = jasność łuku. */
export function arcBrightness(weight: number, max: number): number {
  return max <= 0 ? 1 : 0.45 + (0.55 * weight) / max;
}

/** Hover heksu kategorii: łuki do heksów projektów. */
export function groupArcs(groups: MapSkillGroupDto[], groupId: string): SkillArc[] {
  const g = groups.find((x) => x.id === groupId);
  if (!g) return [];
  const max = Math.max(0, ...g.projects.map((p) => p.weight));
  return g.projects.map((p) => ({ id: p.id, brightness: arcBrightness(p.weight, max) }));
}

/** Hover heksu projektu: łuki do heksów kategorii, w których projekt występuje. */
export function projectSkillArcs(groups: MapSkillGroupDto[], projectId: string): SkillArc[] {
  const hits = groups.flatMap((g) => {
    const p = g.projects.find((x) => x.id === projectId);
    return p ? [{ id: g.id, weight: p.weight }] : [];
  });
  const max = Math.max(0, ...hits.map((h) => h.weight));
  return hits.map((h) => ({ id: h.id, brightness: arcBrightness(h.weight, max) }));
}
