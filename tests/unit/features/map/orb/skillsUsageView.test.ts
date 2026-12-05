import { describe, expect, it } from "vitest";
import type { SkillUsageDto } from "@/contexts/bc_map/schemas";
import {
  CIRCLE_SCALE,
  circleLabel,
  formatTokens,
  measureValue,
  packCircles,
  rankSkills,
} from "@/src/features/map/orb/skillsUsageView";

describe("skala kół i napisy", () => {
  it("największe koło ma najwyżej CIRCLE_SCALE promienia obszaru, a skala jest mniejsza od 1", () => {
    const [only] = packCircles([S("a", 5, 5)], "uses", { w: 400, h: 400 });
    expect(CIRCLE_SCALE).toBeLessThanOrEqual(0.5);
    expect(only.r).toBeLessThanOrEqual(200 * CIRCLE_SCALE);
    expect(only.r).toBeGreaterThan(200 * CIRCLE_SCALE * 0.95);
  });
  it("koła są mniejsze, ale rozłożone na całym obszarze (skalujemy promienie, nie rozstaw)", () => {
    const items = Array.from({ length: 60 }, (_, i) => S(`s${i}`, 60 - i, 1));
    const c = packCircles(items, "uses", { w: 400, h: 400 });
    const left = Math.min(...c.map((x) => x.x - x.r));
    const right = Math.max(...c.map((x) => x.x + x.r));
    expect(right - left).toBeGreaterThan(400 * 0.75);
  });
  it("przy małej liczbie skilli koła są bliżej siebie, ale się nie nakładają", () => {
    const few = packCircles(
      Array.from({ length: 6 }, (_, i) => S(`s${i}`, 6 - i, 1)),
      "uses",
      { w: 400, h: 400 }
    );
    const span = Math.max(...few.map((x) => x.x + x.r)) - Math.min(...few.map((x) => x.x - x.r));
    expect(span).toBeLessThan(400 * 0.75);
    const gaps = few.flatMap((a, i) =>
      few.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r)
    );
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0);
  });
  it("circleLabel: krótka nazwa w dużym kole mieści się w całości", () => {
    expect(circleLabel("handoff", 90)).toEqual({ text: "handoff", size: expect.any(Number) });
  });
  it("circleLabel: długa nazwa jest skracana wielokropkiem i mieści się w szerokości koła", () => {
    const l = circleLabel("finishing-a-development-branch", 45)!;
    expect(l.text.endsWith("…")).toBe(true);
    expect(l.text.length * l.size * 0.56).toBeLessThanOrEqual(45 * 2 * 0.9);
  });
  it("circleLabel: czcionka nie jest większa niż 11 ani mniejsza niż 7", () => {
    expect(circleLabel("a", 400)!.size).toBeLessThanOrEqual(11);
    expect(circleLabel("abc", 20)!.size).toBeGreaterThanOrEqual(7);
  });
  it("circleLabel: w bardzo małym kole nie ma napisu", () => {
    expect(circleLabel("handoff", 10)).toBeNull();
  });
});

const S = (
  name: string,
  uses: number,
  tokens: number,
  slug: string | null = name
): SkillUsageDto => ({
  name,
  slug,
  uses,
  tokens,
  tokensPerRun: uses === 0 ? 0 : Math.round(tokens / uses),
  tokensPerWeek: Math.round(tokens / 4),
});

const ITEMS = [S("a", 10, 100), S("b", 2, 4000), S("c", 0, 0), S("d", 5, 50)];

describe("measureValue", () => {
  it("wybiera pole DTO według miary", () => {
    const i = S("a", 4, 400);
    expect(measureValue(i, "uses")).toBe(4);
    expect(measureValue(i, "perRun")).toBe(100);
    expect(measureValue(i, "perWeek")).toBe(100);
  });
});

describe("rankSkills", () => {
  it("sortuje malejąco po wybranej mierze", () => {
    expect(rankSkills(ITEMS, "uses", false).map((i) => i.name)).toEqual(["a", "d", "b", "c"]);
    expect(rankSkills(ITEMS, "perWeek", false).map((i) => i.name)).toEqual(["b", "a", "d", "c"]);
  });
  it("przy remisie sortuje alfabetycznie", () => {
    expect(rankSkills([S("z", 1, 1), S("m", 1, 1)], "uses", false).map((i) => i.name)).toEqual([
      "m",
      "z",
    ]);
  });
  it("onlyUsed ukrywa skille bez użyć", () => {
    expect(rankSkills(ITEMS, "uses", true).map((i) => i.name)).toEqual(["a", "d", "b"]);
  });
});

describe("packCircles", () => {
  it("większa miara daje większy promień, a miara 0 promień minimalny większy od zera", () => {
    const c = packCircles(rankSkills(ITEMS, "uses", false), "uses", { w: 400, h: 400 });
    const r = Object.fromEntries(c.map((x) => [x.item.name, x.r]));
    expect(r.a).toBeGreaterThan(r.d);
    expect(r.d).toBeGreaterThan(r.b);
    expect(r.c).toBeGreaterThan(0);
    expect(r.c).toBeLessThan(r.b);
  });
  it("koła mieszczą się w podanym obszarze", () => {
    for (const x of packCircles(ITEMS, "uses", { w: 400, h: 300 })) {
      expect(x.x - x.r).toBeGreaterThanOrEqual(-0.5);
      expect(x.x + x.r).toBeLessThanOrEqual(400.5);
      expect(x.y - x.r).toBeGreaterThanOrEqual(-0.5);
      expect(x.y + x.r).toBeLessThanOrEqual(300.5);
    }
  });
  it("pusta lista daje pustą tablicę", () => {
    expect(packCircles([], "uses", { w: 100, h: 100 })).toEqual([]);
  });
});

describe("formatTokens", () => {
  it.each([
    [0, "0"],
    [999, "999"],
    [1500, "1,5k"],
    [2_400_000, "2,4M"],
    [3_100_000_000, "3,1B"],
  ])("%i → %s", (n, out) => {
    expect(formatTokens(n)).toBe(out);
  });
});
