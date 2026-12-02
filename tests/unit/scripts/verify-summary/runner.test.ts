// @vitest-environment node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fixture, runSummary } from "./helpers";

const green = {
  tsc: { exit: 0 },
  vitest: { exit: 0, json: fixture("vitest-pass.json") },
  eslint: { exit: 0, json: "[]" },
};

describe("verify-summary.py: runner komend", () => {
  it("log ma pierwszą linią pełne argv, a katalog tryb 0700", () => {
    const run = runSummary([], green);
    expect(run.logdir).not.toBeNull();
    const first = fs.readFileSync(path.join(run.logdir!, "tsc.log"), "utf8").split("\n")[0];
    expect(first).toBe("npx tsc --noEmit --pretty false");
    expect(fs.statSync(run.logdir!).mode & 0o777).toBe(0o700);
    const vfirst = fs.readFileSync(path.join(run.logdir!, "vitest.log"), "utf8").split("\n")[0];
    expect(vfirst).toBe(`npx vitest run --reporter=json --outputFile=${run.logdir}/vitest.json`);
    const lfirst = fs.readFileSync(path.join(run.logdir!, "lint.log"), "utf8").split("\n")[0];
    expect(lfirst).toBe(
      `npx eslint app lib src tests contexts proxy.ts -f json -o ${run.logdir}/lint.json`
    );
  });

  it("przekroczenie czasu: exit timeout, częściowy log, kod 1, brak osieroconego procesu", () => {
    const marker = String(900000 + (process.pid % 99999));
    const run = runSummary(["--timeout", "1"], {
      ...green,
      vitest: { exit: 0, stdout: "początek wyjścia\n", sleep: Number(marker) },
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("exit: timeout");
    expect(run.stdout).toContain("NIE PRZESZŁO: vitest");
    const log = fs.readFileSync(path.join(run.logdir!, "vitest.log"), "utf8");
    expect(log).toContain("początek wyjścia");
    const left = spawnSync("pgrep", ["-f", `sleep ${marker}`], { encoding: "utf8" });
    expect(left.status).toBe(1); // pgrep: brak dopasowań
    expect(left.stdout.trim()).toBe("");
  });

  it("proces, który pada bez wyniku (137): kod 1 i ogon logu", () => {
    const run = runSummary([], {
      ...green,
      tsc: { exit: 137, stderr: "Killed\n" },
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("exit 137");
    expect(run.stdout).toContain("Killed");
    expect(run.stdout).toContain("NIE PRZESZŁO: tsc");
  });

  it("polskie znaki z narzędzia trafiają do logu bez zmian", () => {
    const run = runSummary([], { ...green, tsc: { exit: 1, stdout: "zażółć gęślą jaźń\n" } });
    const log = fs.readFileSync(path.join(run.logdir!, "tsc.log"), "utf8");
    expect(log).toContain("zażółć gęślą jaźń");
    expect(run.stdout).toContain("zażółć gęślą jaźń");
  });
});
