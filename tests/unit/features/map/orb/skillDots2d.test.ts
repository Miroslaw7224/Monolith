import { describe, expect, it } from "vitest";
import { SKILL_RING_2D, skillDots2d } from "@/src/features/map/orb/rings2d";

const ang = (p: { x: number; y: number }) => Math.atan2(p.y, p.x);

describe("skillDots2d", () => {
  it("promień pierścienia: 0,33 układu", () => {
    expect(SKILL_RING_2D).toBe(0.33);
  });

  it("dwie kategorie po 2: N = 6, przerwy między kategoriami, pierwsza na górze", () => {
    const { dots } = skillDots2d(
      [
        { id: "a", count: 2 },
        { id: "b", count: 2 },
      ],
      100
    );
    expect(dots.map((d) => [d.groupId, d.index])).toEqual([
      ["a", 0],
      ["a", 1],
      ["b", 0],
      ["b", 1],
    ]);
    expect(dots[0].x).toBeCloseTo(0, 6);
    expect(dots[0].y).toBeCloseTo(100, 6);
    for (const d of dots) expect(Math.hypot(d.x, d.y)).toBeCloseTo(100, 6);
    // a1 = pozycja 1 (30°), b0 = pozycja 3 (−90°): przerwa na pozycji 2.
    expect(dots[1].x).toBeCloseTo(100 * Math.cos(Math.PI / 6), 6);
    expect(dots[2].x).toBeCloseTo(0, 6);
    expect(dots[2].y).toBeCloseTo(-100, 6);
  });

  it("jedna kategoria: bez przerw", () => {
    const { dots } = skillDots2d([{ id: "a", count: 3 }], 10);
    expect(ang(dots[1]) - ang(dots[0])).toBeCloseTo((-2 * Math.PI) / 3, 6);
  });

  it("kategoria bez skilli pomijana", () => {
    const { dots, centers } = skillDots2d(
      [
        { id: "a", count: 0 },
        { id: "b", count: 2 },
      ],
      10
    );
    expect(dots).toHaveLength(2);
    expect(centers.has("a")).toBe(false);
    expect(centers.has("b")).toBe(true);
  });

  it("środek łuku: kąt średni pierwszej i ostatniej kropki, na okręgu", () => {
    const { centers } = skillDots2d(
      [
        { id: "a", count: 2 },
        { id: "b", count: 2 },
      ],
      100
    );
    const c = centers.get("a")!;
    expect(Math.hypot(c.x, c.y)).toBeCloseTo(100, 6);
    expect(ang(c)).toBeCloseTo(Math.PI / 2 - Math.PI / 6, 6);
  });

  it("zero skilli: puste", () => {
    const r = skillDots2d([], 100);
    expect(r.dots).toEqual([]);
    expect(r.centers.size).toBe(0);
  });
});
