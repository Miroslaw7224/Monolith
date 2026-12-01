/** Promienie pierścieni w 2D (O6): wokół układu o promieniu `r`. */
export function ringRadii2d(r: number): { projects: number; skills: number; tools: number } {
  return { projects: 1.15 * r, skills: 1.28 * r, tools: 1.4 * r };
}

/** `count` heksów równo na okręgu `radius`: pierwszy na górze (+y), dalej zgodnie z ruchem wskazówek. */
export function hexPositions2d(count: number, radius: number): { x: number; y: number }[] {
  return Array.from({ length: count }, (_, k) => {
    const a = Math.PI / 2 - (k * 2 * Math.PI) / count;
    return { x: radius * Math.cos(a), y: radius * Math.sin(a) };
  });
}

/** Promień pierścienia skilli w 2D (P4), ułamek promienia układu. */
export const SKILL_RING_2D = 0.33;

export type SkillDot2d = { groupId: string; index: number; x: number; y: number };

/**
 * P5/P6: kropki skilli na okręgu `radius`, kolejność kategorii i skilli; między kategoriami (także ostatnią a pierwszą)
 * jedna pusta pozycja, gdy kategorii jest więcej niż jedna. Pierwsza na górze, dalej zgodnie z ruchem wskazówek.
 * `centers`: środek łuku każdej niepustej kategorii (cel łuków i heksu kategorii w 2D).
 */
export function skillDots2d(
  groups: readonly { id: string; count: number }[],
  radius: number
): { dots: SkillDot2d[]; centers: Map<string, { x: number; y: number }> } {
  const used = groups.filter((g) => g.count > 0);
  const total = used.reduce((s, g) => s + g.count, 0);
  const n = total + (used.length > 1 ? used.length : 0);
  const angle = (k: number) => Math.PI / 2 - (k * 2 * Math.PI) / n;
  const dots: SkillDot2d[] = [];
  const centers = new Map<string, { x: number; y: number }>();
  let k = 0;
  for (const g of used) {
    const first = k;
    for (let j = 0; j < g.count; j += 1, k += 1) {
      dots.push({
        groupId: g.id,
        index: j,
        x: radius * Math.cos(angle(k)),
        y: radius * Math.sin(angle(k)),
      });
    }
    const mid = (angle(first) + angle(k - 1)) / 2;
    centers.set(g.id, { x: radius * Math.cos(mid), y: radius * Math.sin(mid) });
    if (used.length > 1) k += 1;
  }
  return { dots, centers };
}
