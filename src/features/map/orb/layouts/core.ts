import type { OrbGraph } from "../model";

/**
 * B12/P3: promień pustego rdzenia wokół ikony mózgu, jako ułamek promienia układu 2D (1); mieści ikonę, liście
 * i pierścień skilli (0,33, spec `2026-12-01-mapa-pierscien-skilli-2d-design.md`).
 */
export const BRAIN_CORE = 0.4;

/** P3: pusty rdzeń, gdy jest mózg albo choć jeden skill (pierścień skilli). */
export function hasCore(g: Pick<OrbGraph, "brain" | "skills">): boolean {
  return g.brain !== null || g.skills.some((s) => s.skills.length > 0);
}

/**
 * Rozsuwa okręgi (środek `cx`,`cy`, promień `r`; całość w kole o promieniu 1) od (0,0) i podaje skalę, po której
 * nic nie wchodzi w koło `core`, a całość mieści się w kole 1. Każdy okrąg przesuwa się o to samo `S` wzdłuż
 * własnego kierunku od środka (dla środka w (0,0): w prawo). Takie przesunięcie nie zmniejsza odległości między
 * środkami (`(a−b)·(â−b̂) ≥ 0`), więc okręgi, które się nie nakładały, dalej się nie nakładają.
 * `o` (okrąg nad środkiem) zwiększa `S`; `C' = core·(1+o)/(1−core)` daje po skali rdzeń ≥ `core`.
 */
export function coreShift(
  cx: Float32Array,
  cy: Float32Array,
  r: Float32Array,
  core = BRAIN_CORE
): { dx: Float32Array; dy: Float32Array; scale: number } {
  const n = cx.length;
  const dx = new Float32Array(n);
  const dy = new Float32Array(n);
  if (n === 0) return { dx, dy, scale: 1 };
  let overlap = 0;
  for (let i = 0; i < n; i += 1) overlap = Math.max(overlap, r[i] - Math.hypot(cx[i], cy[i]));
  const shift = (core * (1 + overlap)) / (1 - core) + overlap;
  let extent = 0;
  for (let i = 0; i < n; i += 1) {
    const d = Math.hypot(cx[i], cy[i]);
    dx[i] = d > 0 ? (cx[i] / d) * shift : shift;
    dy[i] = d > 0 ? (cy[i] / d) * shift : 0;
    extent = Math.max(extent, d + shift + r[i]);
  }
  return { dx, dy, scale: extent > 0 ? 1 / extent : 1 };
}
