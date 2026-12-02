// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fixture, runSummary } from "./helpers";

const rest = {
  tsc: { exit: 0 },
  vitest: { exit: 0, json: fixture("vitest-pass.json") },
};

describe("verify-summary.py: parser lint", () => {
  it("tylko ostrzeżenia przy exit 0 → błędów: 0, ostrzeżeń: 1, PRZESZŁO", () => {
    const run = runSummary([], { ...rest, eslint: { exit: 0, json: fixture("lint-warn.json") } });
    expect(run.stdout).toMatch(/^lint {20}exit 0 {3}błędów: 0, ostrzeżeń: 1$/m);
    expect(run.stdout).not.toContain("MindMapEditor");
    expect(run.stdout).toMatch(/^PRZESZŁO$/m);
    expect(run.status).toBe(0);
  });

  it("błąd lintu → pozycja plik:linia z regułą, NIE PRZESZŁO: lint", () => {
    const run = runSummary([], { ...rest, eslint: { exit: 1, json: fixture("lint-err.json") } });
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/^lint {20}exit 1 {3}błędów: 1, ostrzeżeń: 0$/m);
    expect(run.stdout).toContain(
      "  tests/unit/zz_tmp/e.ts:1  @typescript-eslint/no-explicit-any Unexpected any. Specify a different type."
    );
    expect(run.stdout).toMatch(/^NIE PRZESZŁO: lint$/m);
  });

  it("uszkodzony JSON lintu → PARSOWANIE NIE POWIODŁO SIĘ", () => {
    const run = runSummary([], { ...rest, eslint: { exit: 0, stdout: "coś\n", json: "[" } });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("PARSOWANIE NIE POWIODŁO SIĘ");
  });

  it("wpis z ruleId null nie wywraca skryptu", () => {
    const json = JSON.stringify([
      {
        filePath: `${process.cwd()}/src/x.ts`,
        errorCount: 1,
        warningCount: 0,
        messages: [{ ruleId: null, severity: 2, line: 4, message: "Parsing error: coś\nwięcej" }],
      },
    ]);
    const run = runSummary([], { ...rest, eslint: { exit: 1, json } });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("  src/x.ts:4  Parsing error: coś");
    expect(run.stdout).not.toContain("więcej\n");
  });
});
