import type { OrbGraph } from "./model";

/** B14: łuki mózgu przygaszone, bo blending addytywny przepaliłby środek mapy. */
export const BRAIN_ARC_BRIGHTNESS = 0.6;

export type BrainArcTarget =
  | { kind: "hex"; id: string; ring: "projects" | "skills" }
  | { kind: "note"; index: number };

/** Cele łuków ze środka: heksy projektów i kategorii skilli (każda raz), notatki obecne na mapie. Liście bez łuków. */
export function brainArcTargets(g: Pick<OrbGraph, "brain" | "index">): BrainArcTarget[] {
  const out: BrainArcTarget[] = [];
  const groups = new Set<string>();
  for (const l of g.brain?.links ?? []) {
    if (l.kind === "project") out.push({ kind: "hex", id: l.id, ring: "projects" });
    else if (l.kind === "skill" && !groups.has(l.groupId)) {
      groups.add(l.groupId);
      out.push({ kind: "hex", id: l.groupId, ring: "skills" });
    } else if (l.kind === "note") {
      const index = g.index.get(l.id);
      if (index !== undefined) out.push({ kind: "note", index });
    }
  }
  return out;
}

/** Indeksy notatek wskazanych przez mózg (zostają jasne przy zaznaczeniu, B16). */
export function brainNoteIndices(g: Pick<OrbGraph, "brain" | "index">): Set<number> {
  const out = new Set<number>();
  for (const t of brainArcTargets(g)) if (t.kind === "note") out.add(t.index);
  return out;
}

/** Nazwy plików spoza mapy (liście wokół ikony). */
export function brainLeaves(g: Pick<OrbGraph, "brain">): string[] {
  return (g.brain?.links ?? []).flatMap((l) => (l.kind === "leaf" ? [l.label] : []));
}
