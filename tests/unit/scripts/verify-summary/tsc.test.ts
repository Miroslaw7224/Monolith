// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fixture, runSummary } from "./helpers";

const rest = {
  vitest: { exit: 0, json: fixture("vitest-pass.json") },
  eslint: { exit: 0, json: "[]" },
};

function errors(n: number): string {
  return Array.from(
    { length: n },
    (_, i) =>
      `src/a${i}.ts(${i + 1},5): error TS2322: Type 'string' is not assignable to type 'number'.`
  ).join("\n");
}

describe("verify-summary.py: parser tsc", () => {
  it("3 błędy, exit 2 → liczba i trzy pozycje, lint nadal uruchomiony", () => {
    const run = runSummary([], { ...rest, tsc: { exit: 2, stdout: errors(3) + "\n" } });
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/^tsc {21}exit 2 {3}błędów: 3$/m);
    expect(run.stdout).toContain(
      "  src/a0.ts:1  TS2322 Type 'string' is not assignable to type 'number'."
    );
    expect(run.stdout).toContain("  src/a2.ts:3  TS2322");
    expect(run.stdout).toMatch(/^lint {20}exit 0 /m);
  });

  it("wielolinijkowy komunikat: na liście tylko pierwsza linia", () => {
    const text =
      "src/a.ts(1,1): error TS2345: Argument of type 'X' is not assignable.\n  Type 'X' is missing the following properties: y, z\n";
    const run = runSummary([], { ...rest, tsc: { exit: 2, stdout: text } });
    expect(run.stdout).toContain("  src/a.ts:1  TS2345 Argument of type 'X' is not assignable.");
    expect(run.stdout).not.toContain("is missing the following");
  });

  it("limit: 20 błędów bez 'więcej', 21 z dokładnym literałem, 0 bez listy", () => {
    const r20 = runSummary([], { ...rest, tsc: { exit: 2, stdout: errors(20) } });
    expect(r20.stdout.match(/^ {2}src\/a\d+\.ts:/gm)).toHaveLength(20);
    expect(r20.stdout).not.toContain("więcej");
    const r21 = runSummary([], { ...rest, tsc: { exit: 2, stdout: errors(21) } });
    expect(r21.stdout.match(/^ {2}src\/a\d+\.ts:/gm)).toHaveLength(20);
    expect(r21.stdout).toContain("  i 1 więcej, zob. log");
    const r0 = runSummary([], { ...rest, tsc: { exit: 0 } });
    expect(r0.stdout).toMatch(/^tsc {21}exit 0 {3}błędów: 0$/m);
    expect(r0.stdout).not.toMatch(/^ {2}src\//m);
    const lim = runSummary(["--limit", "2"], { ...rest, tsc: { exit: 2, stdout: errors(3) } });
    expect(lim.stdout).toContain("  i 1 więcej, zob. log");
  });

  it("exit ≠ 0 bez dopasowań (zły tsconfig): PARSOWANIE NIE POWIODŁO SIĘ i ogon 40 linii", () => {
    const lines = Array.from({ length: 60 }, (_, i) => `linia ${i + 1}`).join("\n");
    const run = runSummary([], { ...rest, tsc: { exit: 1, stdout: lines + "\n" } });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("PARSOWANIE NIE POWIODŁO SIĘ");
    expect(run.stdout).toContain("linia 60");
    expect(run.stdout).toContain("linia 21");
    expect(run.stdout).not.toContain("linia 20\n");
    const tail5 = runSummary(["--tail", "5"], { ...rest, tsc: { exit: 1, stdout: lines + "\n" } });
    expect(tail5.stdout).toContain("linia 56");
    expect(tail5.stdout).not.toContain("linia 55\n");
  });

  it("próbka z prawdziwego tsc daje dwa błędy", () => {
    const run = runSummary([], { ...rest, tsc: { exit: 2, stdout: fixture("tsc-err.txt") } });
    expect(run.stdout).toMatch(/^tsc {21}exit 2 {3}błędów: 2$/m);
    expect(run.stdout).toContain("tests/unit/zz_tmp/t.ts:1  TS2322");
  });
});
