// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fixture, runSummary } from "./helpers";

const P = "tests/unit/scripts/scripts-executable.test.ts";
const passTotal = JSON.parse(fixture("vitest-pass.json")).numTotalTests;
const green = {
  tsc: { exit: 0 },
  vitest: { exit: 0, json: fixture("vitest-pass.json") },
  eslint: { exit: 0, json: fixture("lint-warn.json") },
  build: { exit: 0 },
};

describe("verify-summary.py: wynik końcowy", () => {
  it("wszystko zielone, bez ścieżek i bez --build: dokładny kształt wyniku", () => {
    const run = runSummary([], green);
    expect(run.status).toBe(0);
    const d = run.logdir!;
    expect(run.stdout).toBe(
      [
        `tsc                     exit 0   błędów: 0`,
        `vitest                  exit 0   testów: ${passTotal}`,
        `lint                    exit 0   błędów: 0, ostrzeżeń: 1`,
        `nie uruchomiono: build (brak --build)`,
        `PRZESZŁO`,
        `pełne logi i raporty: ${d}/{tsc,vitest,lint}.log, vitest.json, lint.json`,
        ``,
      ].join("\n")
    );
  });

  it("--build: sekcja build, brak linii 'nie uruchomiono'", () => {
    const run = runSummary(["--build"], green);
    expect(run.status).toBe(0);
    expect(run.stdout).toMatch(/^build {19}exit 0$/m);
    expect(run.stdout).not.toContain("nie uruchomiono");
    expect(run.stdout).toContain(`${run.logdir}/{tsc,vitest,lint,build}.log`);
  });

  it("--build, który pada: ogon 40 linii, bez etykiety parsowania, NIE PRZESZŁO: build", () => {
    const out = Array.from({ length: 50 }, (_, i) => `b${i + 1}`).join("\n") + "\n";
    const run = runSummary(["--build"], { ...green, build: { exit: 1, stdout: out } });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("b50");
    expect(run.stdout).toContain("b11");
    expect(run.stdout).not.toContain("b10\n");
    expect(run.stdout).not.toContain("PARSOWANIE");
    expect(run.stdout).toMatch(/^NIE PRZESZŁO: build$/m);
  });

  it("ścieżka bez --build: jedna linia z dwiema częściami po średniku", () => {
    const run = runSummary([P], green);
    expect(run.stdout).toMatch(
      new RegExp(`^nie uruchomiono: build \\(brak --build\\); pełny vitest \\(tylko ${P}\\)$`, "m")
    );
    expect(run.stdout.match(/nie uruchomiono/g)).toHaveLength(1);
  });

  it("ścieżka z --build: tylko część o vitest", () => {
    const run = runSummary([P, "--build"], green);
    expect(run.stdout).toMatch(new RegExp(`^nie uruchomiono: pełny vitest \\(tylko ${P}\\)$`, "m"));
    expect(run.stdout).not.toContain("brak --build");
  });
});
