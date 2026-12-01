// @vitest-environment node
import { describe, expect, it } from "vitest";
import { computeDim, DIMMED } from "@/src/features/map/orb/dim";
import { normalize, score, search } from "@/src/features/map/orb/search";

const items = ["Supabase", "supabase-auth-flow", "żółw", "Postgres"].map((label, i) => ({
  i,
  label,
  id: `Knowledge/${label.toLowerCase()}`,
}));

describe("normalize", () => {
  it("małe litery, bez ogonków, ł → l", () => {
    expect(normalize("Żółw Łódź")).toBe("zolw lodz");
  });
});

describe("score", () => {
  it("ciągłe od początku: 3; od początku słowa: 3 − i/1000; w środku słowa: 2 − i/1000", () => {
    expect(score("supabase", "supabase")).toBe(3);
    expect(score("auth", "supabase-auth-flow")).toBeCloseTo(3 - 9 / 1000, 9);
    expect(score("base", "supabase")).toBeCloseTo(2 - 4 / 1000, 9);
  });
  it("podsekwencja: 1 − luki/(luki + długość zapytania), niezależnie od długości tekstu", () => {
    expect(score("spb", "supabase")).toBeCloseTo(0.6, 9);
    expect(score("spb", "supabase-auth-flow")).toBeCloseTo(0.6, 9);
  });
  it("brak dopasowania i puste zapytanie → 0", () => {
    expect(score("xyz", "supabase")).toBe(0);
    expect(score("", "supabase")).toBe(0);
  });
});

describe("search", () => {
  it("kolejność: wynik, potem krótsza etykieta", () => {
    expect(search("supabase", items).map((h) => items[h.i].label)).toEqual([
      "Supabase",
      "supabase-auth-flow",
    ]);
  });
  it("bez ogonków i z podsekwencją", () => {
    expect(search("zolw", items).map((h) => items[h.i].label)).toEqual(["żółw"]);
    expect(search("spb", items)[0]).toEqual({ i: 0, score: 0.6 });
  });
  it("puste i bez trafień → []", () => {
    expect(search("", items)).toEqual([]);
    expect(search("   ", items)).toEqual([]);
    expect(search("qqq", items)).toEqual([]);
  });
});

describe("computeDim", () => {
  const clusterOf = Uint16Array.from([0, 0, 1, 1]);
  it("bez filtrów wszystko jasne", () => {
    expect(Array.from(computeDim(clusterOf, null, null))).toEqual([1, 1, 1, 1]);
  });
  it("mózg (keep): jasne tylko wskazane notatki", () => {
    expect(Array.from(computeDim(clusterOf, null, null, new Set([2])))).toEqual(
      [DIMMED, DIMMED, 1, DIMMED].map(Math.fround)
    );
  });
  it("izolacja kategorii przygasza resztę", () => {
    expect(Array.from(computeDim(clusterOf, 1, null))).toEqual(
      [DIMMED, DIMMED, 1, 1].map(Math.fround)
    );
  });
  it("trafienia wyszukiwania mają pierwszeństwo, reszta przygaszona", () => {
    expect(Array.from(computeDim(clusterOf, null, new Set([0, 3])))).toEqual(
      [1, DIMMED, DIMMED, 1].map(Math.fround)
    );
  });
  it("izolacja i wyszukiwanie razem: jasne tylko trafienia w izolowanej kategorii", () => {
    expect(Array.from(computeDim(clusterOf, 1, new Set([0, 3])))).toEqual(
      [DIMMED, DIMMED, DIMMED, 1].map(Math.fround)
    );
  });
});
