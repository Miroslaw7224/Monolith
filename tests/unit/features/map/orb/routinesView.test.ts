import { describe, expect, it } from "vitest";
import type { RoutineDto } from "@/contexts/bc_map/schemas";
import {
  countByStatus,
  filterRoutines,
  formatPerWeek,
  sortRoutines,
} from "@/src/features/map/orb/routinesView";

const R = (id: string, over: Partial<RoutineDto> = {}): RoutineDto => ({
  id,
  name: id,
  kind: "app",
  source: "registry",
  status: "active",
  schedule: { type: "text", text: "" },
  days: null,
  tokens: { state: "unknown" },
  note: null,
  skill: null,
  ...over,
});

const every = (next: string): RoutineDto["schedule"] => ({ type: "every", n: 1, unit: "d", next });

describe("filterRoutines i countByStatus", () => {
  const items = [R("a"), R("b", { status: "on_demand" }), R("c", { status: "paused" }), R("d")];
  it("filtruje po statusie, a „all” zwraca wszystko", () => {
    expect(filterRoutines(items, "active").map((i) => i.id)).toEqual(["a", "d"]);
    expect(filterRoutines(items, "paused").map((i) => i.id)).toEqual(["c"]);
    expect(filterRoutines(items, "all")).toHaveLength(4);
  });
  it("liczy wiersze w każdym filtrze", () => {
    expect(countByStatus(items)).toEqual({ active: 2, on_demand: 1, paused: 1, all: 4 });
  });
});

describe("sortRoutines", () => {
  it("po tokenach: liczby malejąco, potem „bez modelu”, potem nieznane; remis po nazwie", () => {
    const items = [
      R("n", { tokens: { state: "unknown" } }),
      R("b", { tokens: { state: "none" } }),
      R("a", { tokens: { state: "count", perWeek: 10 } }),
      R("z", { tokens: { state: "count", perWeek: 99 } }),
      R("y", { tokens: { state: "count", perWeek: 10 } }),
    ];
    expect(sortRoutines(items, "tokens").map((i) => i.id)).toEqual(["z", "a", "y", "b", "n"]);
  });
  it("po nazwie", () => {
    expect(sortRoutines([R("b"), R("a")], "name").map((i) => i.id)).toEqual(["a", "b"]);
  });
  it("po następnym terminie: najbliższy pierwszy, bez daty na końcu", () => {
    const items = [
      R("x"),
      R("pozno", { schedule: every("2027-01-03") }),
      R("wczesnie", { schedule: every("2026-12-20") }),
    ];
    expect(sortRoutines(items, "next").map((i) => i.id)).toEqual(["wczesnie", "pozno", "x"]);
  });
  it("nie zmienia tablicy wejściowej", () => {
    const items = [R("b"), R("a")];
    sortRoutines(items, "name");
    expect(items.map((i) => i.id)).toEqual(["b", "a"]);
  });
});

describe("formatPerWeek", () => {
  it("skraca tokeny i dopisuje jednostkę", () => {
    expect(formatPerWeek(854_800)).toBe("854,8k tok/tydz.");
    expect(formatPerWeek(0)).toBe("0 tok/tydz.");
  });
});
