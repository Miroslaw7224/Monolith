// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fixture, runSummary } from "./helpers";

const rest = {
  tsc: { exit: 0 },
  eslint: { exit: 0, json: "[]" },
};

/** Próbka z jedną porażką, rozmnożona do dwóch (różne tytuły, ten sam plik). */
function twoFailures(): string {
  const d = JSON.parse(fixture("vitest-fail.json"));
  const a = d.testResults[0].assertionResults[0];
  d.testResults[0].assertionResults.push({ ...a, title: "druga pada", fullName: "druga pada" });
  d.numTotalTests = 2;
  d.numFailedTests = 2;
  return JSON.stringify(d);
}

describe("verify-summary.py: parser vitest", () => {
  it("wszystko przechodzi → liczba testów i PRZESZŁO", () => {
    const d = JSON.parse(fixture("vitest-pass.json"));
    const run = runSummary([], { ...rest, vitest: { exit: 0, json: JSON.stringify(d) } });
    expect(run.stdout).toMatch(
      new RegExp(`^vitest {18}exit 0 {3}testów: ${d.numTotalTests}$`, "m")
    );
    expect(run.stdout).toMatch(/^PRZESZŁO$/m);
    expect(run.status).toBe(0);
  });

  it("dwie porażki → dwie pozycje plik:linia, jedna linia komunikatu, kod 1", () => {
    const run = runSummary([], { ...rest, vitest: { exit: 1, json: twoFailures() } });
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/^vitest {18}exit 1 {3}testów: 2, nie przeszło: 2$/m);
    expect(run.stdout).toContain(
      "  tests/unit/zz_tmp/bad.test.ts:3  pada celowo: AssertionError: expected 1 to be 2 // Object.is equality"
    );
    expect(run.stdout).toContain("  tests/unit/zz_tmp/bad.test.ts:3  druga pada:");
    expect(run.stdout).not.toContain("at file://");
    expect(run.stdout).toContain("NIE PRZESZŁO: vitest");
  });

  it("suite padnięty na imporcie: pokazuje komunikat pliku, nie 'nie przeszło: 0' bez powodu", () => {
    const run = runSummary([], {
      ...rest,
      vitest: { exit: 1, json: fixture("vitest-suite-fail.json") },
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(
      '  tests/unit/zz_tmp/imp.test.ts  Failed to resolve import "./nie-ma-takiego" from "tests/unit/zz_tmp/imp.test.ts". Does the file exist?'
    );
    expect(run.stdout).toContain("NIE PRZESZŁO: vitest");
  });

  it("uszkodzony JSON przy exit 0: PARSOWANIE NIE POWIODŁO SIĘ, ogon logu, NIE PRZESZŁO", () => {
    const out = Array.from({ length: 50 }, (_, i) => `wiersz ${i + 1}`).join("\n") + "\n";
    const run = runSummary([], { ...rest, vitest: { exit: 0, stdout: out, json: "{" } });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("PARSOWANIE NIE POWIODŁO SIĘ");
    expect(run.stdout).toContain("wiersz 50");
    expect(run.stdout).toContain("wiersz 11");
    expect(run.stdout).not.toContain("wiersz 10\n");
    expect(run.stdout).toContain("NIE PRZESZŁO: vitest");
  });

  it("brak pliku JSON: to samo", () => {
    const run = runSummary([], { ...rest, vitest: { exit: 0, stdout: "nic\n" } });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("PARSOWANIE NIE POWIODŁO SIĘ");
  });

  it("testów: 0 przy exit 0 (istniejący plik bez testów) → NIE PRZESZŁO", () => {
    const d = JSON.parse(fixture("vitest-pass.json"));
    d.numTotalTests = 0;
    d.testResults = [];
    const run = runSummary(["package.json"], {
      ...rest,
      vitest: { exit: 0, json: JSON.stringify(d) },
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/^vitest {18}exit 0 {3}testów: 0$/m);
    expect(run.stdout).toContain("NIE PRZESZŁO: vitest");
  });

  it("dwie porażki naraz (tsc i vitest): linia statusu wymienia obie, lint nadal jest", () => {
    const run = runSummary([], {
      tsc: { exit: 2, stdout: "src/a.ts(1,1): error TS2322: x\n" },
      vitest: { exit: 1, json: twoFailures() },
      eslint: { exit: 0, json: "[]" },
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/^NIE PRZESZŁO: tsc, vitest$/m);
    expect(run.stdout).toMatch(/^lint {20}exit 0 /m);
  });
  it.each([["{}"], ["[]"], ['{"numTotalTests":1,"numFailedTests":0,"testResults":[null]}']])(
    "JSON o złym kształcie (%s) → PARSOWANIE NIE POWIODŁO SIĘ, bez tracebacku",
    (json) => {
      const run = runSummary([], { ...rest, vitest: { exit: 0, json } });
      expect(run.status).toBe(1);
      expect(run.stdout).toContain("PARSOWANIE NIE POWIODŁO SIĘ");
      expect(run.stderr).not.toContain("Traceback");
    }
  );

  it("awaria hooka przy obecnych wynikach testów: komunikat suite nie ginie", () => {
    const d = JSON.parse(fixture("vitest-pass.json"));
    d.testResults[0].status = "failed";
    d.testResults[0].message = "beforeAll padł: coś\nstos";
    const run = runSummary([], { ...rest, vitest: { exit: 1, json: JSON.stringify(d) } });
    expect(run.stdout).toContain(
      "tests/unit/scripts/scripts-executable.test.ts  beforeAll padł: coś"
    );
  });
});
