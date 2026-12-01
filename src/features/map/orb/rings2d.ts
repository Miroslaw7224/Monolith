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

export type SkillDot2d = { groupId: string; index: number; x: number; y: number };

/** Najmniejszy odstęp kropek skilli w rzędzie (notatki: 1); trochę ciaśniej, żeby rzędy były pełne i równe. */
export const MIN_SPACING = 0.85;

/**
 * Skille rzędami wokół mózgu (Rings), w jednostkach odstępu kropek (1). Skille po kolei, bez przerw między kategoriami
 * (kategoria zostaje tylko w danych kropki: podpis i hover). Rząd `r` ma promień `inner + r` i mieści `floor(2πR)` pozycji; ostatni rząd
 * rozkłada swoje pozycje równo po okręgu. Pierwsza pozycja rzędu na górze, dalej zgodnie z ruchem wskazówek.
 * Więcej skilli = więcej rzędów: pierścień rośnie sam. `outer` = promień ostatniego rzędu (`inner`, gdy brak skilli).
 */
export function skillRows(
  groups: readonly { id: string; count: number }[],
  inner: number
): { dots: SkillDot2d[]; rows: number; outer: number } {
  const slots: { groupId: string; index: number }[] = [];
  for (const g of groups)
    for (let j = 0; j < g.count; j += 1) slots.push({ groupId: g.id, index: j });
  // Najmniej rzędów przy odstępie co najmniej MIN_SPACING, potem równa gęstość: każdy rząd to pełny okrąg z pozycjami
  // proporcjonalnie do obwodu (odstęp w rzędach prawie taki sam jak u notatek, bez rzadkich i rozsypanych rzędów).
  const capacity = (r: number) =>
    Math.max(1, Math.floor((2 * Math.PI * (inner + r)) / MIN_SPACING));
  let rows = 0;
  let room = 0;
  while (room < slots.length) room += capacity(rows++);
  const takes: number[] = [];
  let left = slots.length;
  let capLeft = room;
  for (let r = 0; r < rows; r += 1) {
    const take = r === rows - 1 ? left : Math.round((left * capacity(r)) / capLeft);
    takes.push(take);
    left -= take;
    capLeft -= capacity(r);
  }
  const dots: SkillDot2d[] = [];
  let q = 0;
  takes.forEach((take, r) => {
    const radius = inner + r;
    for (let s = 0; s < take; s += 1) {
      const slot = slots[q + s];
      const a = Math.PI / 2 - (s * 2 * Math.PI) / take;
      dots.push({ ...slot, x: radius * Math.cos(a), y: radius * Math.sin(a) });
    }
    q += take;
  });
  return { dots, rows, outer: rows > 0 ? inner + rows - 1 : inner };
}
