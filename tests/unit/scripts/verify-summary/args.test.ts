// @vitest-environment node
import { describe, expect, it } from "vitest";
import { argvOf, logDirs, runSummary } from "./helpers";

const OK_PATH = "tests/unit/scripts/scripts-executable.test.ts";

describe("verify-summary.py: argumenty odrzucane kodem 2 (komendy nie startują)", () => {
  it.each([
    ["kropki w górę", ["../x"]],
    ["flaga zamiast ścieżki", ["-flaga"]],
    ["ścieżka absolutna", ["/abs/x.ts"]],
    ["tylda", ["~/x"]],
    ["ukośnik odwrotny", ["a\\b.ts"]],
    ["nieistniejąca ścieżka", ["nie-ma-takiego.test.ts"]],
    ["--timeout nienumeryczny", ["--timeout", "abc"]],
    ["--limit zero", ["--limit", "0"]],
    ["--limit bez wartości", ["--limit"]],
    ["nieznana flaga", ["--nieznana"]],
    ["skrót flagi", ["--lim", "5"]],
    ["jedna zła z dwóch ścieżek", [OK_PATH, "nie-ma.ts"]],
  ])("%s", (_name, args) => {
    const run = runSummary(args);
    expect(run.status).toBe(2);
    expect(run.stdout).toBe("");
    expect(logDirs(run)).toEqual([]);
    expect(argvOf(run, "tsc")).toBeNull();
    expect(argvOf(run, "vitest")).toBeNull();
    expect(argvOf(run, "eslint")).toBeNull();
  });

  it("poprawna ścieżka i flagi przechodzą walidację", () => {
    const run = runSummary([OK_PATH, "--limit", "5", "--tail", "7", "--timeout", "30"]);
    expect(run.status).not.toBe(2);
    expect(argvOf(run, "vitest")).toContain(OK_PATH);
  });
});
