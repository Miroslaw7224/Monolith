import type { OrbGraph } from "../model";
import type { SkillSlots } from "./types";

/** Liczba kropek skilli: wszystkie skille kategorii po kolei (puste kategorie nie mają kropek). */
export function skillCount(g: Pick<OrbGraph, "skills">): number {
  return g.skills.reduce((s, group) => s + group.skills.length, 0);
}

/** Przejście między układami (jak notatki): liniowo pozycje, promienie, bąbel i etykieta. Bąbel znika, gdy `b` go nie ma. */
export function lerpSkillSlots(a: SkillSlots, b: SkillSlots, t: number): SkillSlots {
  const mix = (x: number, y: number) => x + (y - x) * t;
  const positions = new Float32Array(b.positions.length);
  for (let i = 0; i < positions.length; i += 1)
    positions[i] = mix(a.positions[i] ?? 0, b.positions[i]);
  const radii = new Float32Array(b.radii.length);
  for (let i = 0; i < radii.length; i += 1) radii[i] = mix(a.radii[i] ?? 0, b.radii[i]);
  return {
    positions,
    radii,
    center: [mix(a.center[0], b.center[0]), mix(a.center[1], b.center[1])],
    radius: mix(a.radius, b.radius),
    bubble: t < 0.5 ? a.bubble : b.bubble,
    disk: t < 0.5 ? a.disk : b.disk,
    label: [mix(a.label[0], b.label[0]), mix(a.label[1], b.label[1])],
  };
}

/** Środek kropek każdej kategorii (cel heksu kategorii i łuków w 2D). */
export function skillGroupCenters(
  groups: Pick<OrbGraph, "skills">["skills"],
  slots: SkillSlots
): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  let i = 0;
  for (const g of groups) {
    const count = g.skills.length;
    if (count === 0) continue;
    let x = 0;
    let y = 0;
    for (let j = 0; j < count; j += 1, i += 1) {
      x += slots.positions[i * 3];
      y += slots.positions[i * 3 + 1];
    }
    out.set(g.id, { x: x / count, y: y / count });
  }
  return out;
}

type Arrays = {
  positions: Float32Array;
  centers: Float32Array;
  radii: Float32Array;
  nodeRadii: Float32Array;
};

/**
 * Wydziela skille z połączonych tablic układu (najpierw `n` notatek, potem skille; bąbel skilli jako klaster `k`):
 * notatki zostają w wyniku, skille trafiają do `SkillSlots` z bąblem jak kategoria.
 */
export function splitSkills(n: number, k: number, all: Arrays): Arrays & { skills?: SkillSlots } {
  const m = all.nodeRadii.length - n;
  const notes = {
    positions: all.positions.slice(0, n * 3),
    centers: all.centers.slice(0, k * 3),
    radii: all.radii.slice(0, k),
    nodeRadii: all.nodeRadii.slice(0, n),
  };
  if (m <= 0) return notes;
  const center: [number, number] = [all.centers[k * 3], all.centers[k * 3 + 1]];
  return {
    ...notes,
    skills: {
      positions: all.positions.slice(n * 3),
      radii: all.nodeRadii.slice(n),
      center,
      radius: all.radii[k],
      bubble: true,
      disk: true,
      label: center,
    },
  };
}
