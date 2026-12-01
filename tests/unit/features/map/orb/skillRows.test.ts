import { describe, expect, it } from "vitest";
import { MIN_SPACING, skillRows } from "@/src/features/map/orb/rings2d";

const dist = (p: { x: number; y: number }) => Math.hypot(p.x, p.y);

describe("skillRows (skille rzędami wokół mózgu w Rings)", () => {
  it("mieści się w pierwszym rzędzie: pierwsza kropka na górze, skille po kolei bez przerw", () => {
    // Rząd o promieniu 2 mieści floor(4π) = 12 pozycji; 4 skille = 4 pozycje, równo po okręgu.
    const r = skillRows(
      [
        { id: "a", count: 2 },
        { id: "b", count: 2 },
      ],
      2
    );
    expect(r.rows).toBe(1);
    expect(r.outer).toBe(2);
    expect(r.dots.map((d) => [d.groupId, d.index])).toEqual([
      ["a", 0],
      ["a", 1],
      ["b", 0],
      ["b", 1],
    ]);
    expect(r.dots[0].x).toBeCloseTo(0, 6);
    expect(r.dots[0].y).toBeCloseTo(2, 6);
    // a1 = pozycja 1 z 4: po prawej; b0 = pozycja 2 z 4: na dole (bez przerwy między kategoriami).
    expect(r.dots[1].x).toBeCloseTo(2, 6);
    expect(r.dots[1].y).toBeCloseTo(0, 6);
    expect(r.dots[2].x).toBeCloseTo(0, 6);
    expect(r.dots[2].y).toBeCloseTo(-2, 6);
  });

  it("nie mieści się: kolejne rzędy co 1 na zewnątrz, równa gęstość (proporcjonalnie do obwodu)", () => {
    // Przy odstępie ≥ 0,85: R = 1 mieści 7, R = 2 mieści 14 (razem 21); 9 skilli → round(9·7/21) = 3 i 6.
    const r = skillRows([{ id: "a", count: 9 }], 1);
    expect(r.rows).toBe(2);
    expect(r.outer).toBe(2);
    expect(r.dots.filter((d) => Math.abs(dist(d) - 1) < 1e-6)).toHaveLength(3);
    expect(r.dots.filter((d) => Math.abs(dist(d) - 2) < 1e-6)).toHaveLength(6);
  });

  it("kategoria bez skilli pomijana; zero skilli: zero rzędów", () => {
    expect(skillRows([{ id: "a", count: 0 }], 3)).toEqual({ dots: [], rows: 0, outer: 3 });
    const r = skillRows(
      [
        { id: "a", count: 0 },
        { id: "b", count: 3 },
      ],
      3
    );
    expect(r.dots.map((d) => d.groupId)).toEqual(["b", "b", "b"]);
  });

  it("47 skilli od rzędu 3 (jak w vaulcie): dwa pełne rzędy, odstęp nie mniejszy niż MIN_SPACING", () => {
    const r = skillRows([{ id: "a", count: 47 }], 3);
    expect(r.rows).toBe(2);
    for (let i = 0; i < r.dots.length; i += 1)
      for (let j = i + 1; j < r.dots.length; j += 1) {
        const d = Math.hypot(r.dots[i].x - r.dots[j].x, r.dots[i].y - r.dots[j].y);
        expect(d).toBeGreaterThanOrEqual(MIN_SPACING - 1e-6);
      }
  });
});
