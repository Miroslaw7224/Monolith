// @vitest-environment node
import { describe, expect, it } from "vitest";
import { BRAIN_CORE, coreShift } from "@/src/features/map/orb/layouts/core";

const EPS = 1e-6;

/** Okręgi po przesunięciu i skali: środki i promienie. */
function apply(cx: number[], cy: number[], r: number[]) {
  const s = coreShift(new Float32Array(cx), new Float32Array(cy), new Float32Array(r));
  return cx.map((x, i) => ({
    x: (x + s.dx[i]) * s.scale,
    y: (cy[i] + s.dy[i]) * s.scale,
    r: r[i] * s.scale,
  }));
}

describe("coreShift", () => {
  it("okrąg nad środkiem: wypchnięty poza rdzeń, w kole 1", () => {
    const [c] = apply([0], [0], [1]);
    expect(Math.hypot(c.x, c.y) - c.r).toBeGreaterThanOrEqual(BRAIN_CORE - EPS);
    expect(Math.hypot(c.x, c.y) + c.r).toBeLessThanOrEqual(1 + EPS);
  });

  it("styczne okręgi dalej się nie nakładają, oba poza rdzeniem", () => {
    const [a, b] = apply([-0.5, 0.5], [0, 0], [0.5, 0.5]);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r - EPS);
    for (const c of [a, b]) {
      expect(Math.hypot(c.x, c.y) - c.r).toBeGreaterThanOrEqual(BRAIN_CORE - EPS);
      expect(Math.hypot(c.x, c.y) + c.r).toBeLessThanOrEqual(1 + EPS);
    }
  });

  it("puste wejście: skala 1", () => {
    const s = coreShift(new Float32Array(0), new Float32Array(0), new Float32Array(0));
    expect(s.scale).toBe(1);
    expect(s.dx).toHaveLength(0);
  });
});
