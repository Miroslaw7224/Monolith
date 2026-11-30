export type RingKind = "projects" | "skills" | "tools";

/** Cele trafienia we współrzędnych ekranu (piksele CSS płótna). `z` = głębokość NDC (mniejsza = bliżej). */
export type PickTargets = {
  points: { x: number; y: number; i: number; z?: number }[];
  hexes: { x: number; y: number; r: number; id: string; ring: RingKind }[];
  bubbles: { x: number; y: number; r: number; cluster: number }[];
};

export type PickResult =
  | { kind: "hex"; id: string; ring: RingKind }
  | { kind: "note"; index: number }
  | { kind: "cluster"; index: number }
  | null;

export const NOTE_PICK_RADIUS = 8;

/**
 * Co jest pod kursorem: najpierw heks pierścienia, potem najbliższa notatka (≤ 8 px; remis: bliżej kamery),
 * na końcu (2D) najmniejszy bąbel kategorii. Przegląd liniowy: przy 5000 punktach to ułamek milisekundy.
 */
export function pick(t: PickTargets, x: number, y: number): PickResult {
  for (const h of t.hexes) {
    if (Math.hypot(h.x - x, h.y - y) <= h.r) return { kind: "hex", id: h.id, ring: h.ring };
  }
  let best = -1;
  let bestD = Infinity;
  let bestZ = Infinity;
  for (const p of t.points) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d > NOTE_PICK_RADIUS) continue;
    const z = p.z ?? 0;
    if (d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && z < bestZ)) {
      best = p.i;
      bestD = d;
      bestZ = z;
    }
  }
  if (best >= 0) return { kind: "note", index: best };
  let bubble = -1;
  let bubbleR = Infinity;
  for (const b of t.bubbles) {
    if (Math.hypot(b.x - x, b.y - y) <= b.r && b.r < bubbleR) {
      bubble = b.cluster;
      bubbleR = b.r;
    }
  }
  return bubble >= 0 ? { kind: "cluster", index: bubble } : null;
}
