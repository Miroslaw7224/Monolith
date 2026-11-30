// @vitest-environment node
import { describe, expect, it } from "vitest";
import { pick } from "@/src/features/map/orb/picking";
import { hexPositions2d, ringRadii2d } from "@/src/features/map/orb/rings2d";

const empty = { points: [], hexes: [], bubbles: [] };

describe("pick", () => {
  it("trafia notatkę w promieniu 8 px, dalej nie", () => {
    const t = { ...empty, points: [{ x: 100, y: 100, i: 0 }] };
    expect(pick(t, 105, 100)).toEqual({ kind: "note", index: 0 });
    expect(pick(t, 109, 100)).toBeNull();
  });

  it("z kilku notatek wybiera najbliższą, przy remisie bliższą kamerze", () => {
    const t = {
      ...empty,
      points: [
        { x: 100, y: 100, i: 0, z: 0.9 },
        { x: 103, y: 100, i: 1, z: 0.5 },
        { x: 100, y: 100, i: 2, z: 0.4 },
      ],
    };
    expect(pick(t, 100, 100)).toEqual({ kind: "note", index: 2 });
  });

  it("heks wygrywa z notatką pod nim", () => {
    const t = {
      ...empty,
      points: [{ x: 100, y: 100, i: 0 }],
      hexes: [{ x: 100, y: 100, r: 20, id: "nexus", ring: "projects" as const }],
    };
    expect(pick(t, 110, 100)).toEqual({ kind: "hex", id: "nexus", ring: "projects" });
  });

  it("pusty obszar bąbla → kategoria (2D)", () => {
    const t = { ...empty, bubbles: [{ x: 0, y: 0, r: 50, cluster: 3 }] };
    expect(pick(t, 10, 10)).toEqual({ kind: "cluster", index: 3 });
    expect(pick(t, 60, 0)).toBeNull();
  });

  it("z zagnieżdżonych bąbli wybiera mniejszy", () => {
    const t = {
      ...empty,
      bubbles: [
        { x: 0, y: 0, r: 100, cluster: 1 },
        { x: 0, y: 0, r: 30, cluster: 2 },
      ],
    };
    expect(pick(t, 5, 5)).toEqual({ kind: "cluster", index: 2 });
  });
});

describe("rings2d", () => {
  it("promienie pierścieni 2D względem promienia układu", () => {
    const r = ringRadii2d(100);
    expect(r.projects).toBeCloseTo(115, 9);
    expect(r.skills).toBeCloseTo(128, 9);
    expect(r.tools).toBeCloseTo(140, 9);
  });

  it("heksy równo na okręgu, pierwszy na górze, zgodnie z ruchem wskazówek", () => {
    const p = hexPositions2d(4, 100);
    expect(p).toHaveLength(4);
    expect(p[0].x).toBeCloseTo(0, 6);
    expect(p[0].y).toBeCloseTo(100, 6);
    expect(p[1].x).toBeCloseTo(100, 6);
    expect(p[1].y).toBeCloseTo(0, 6);
    for (const q of p) expect(Math.hypot(q.x, q.y)).toBeCloseTo(100, 6);
  });

  it("zero heksów → pusta lista", () => {
    expect(hexPositions2d(0, 100)).toEqual([]);
  });
});
