import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const ROOT = process.cwd();
export const SCRIPT = path.join(ROOT, "scripts/verify-summary.py");
export const FIXTURES = path.join(ROOT, "tests/unit/scripts/verify-summary/fixtures");

export type Tool = "tsc" | "vitest" | "eslint" | "build";
export type FakeSpec = Partial<
  Record<
    Tool,
    {
      exit?: number;
      stdout?: string;
      stderr?: string;
      /** Zawartość raportu JSON zapisywanego pod --outputFile / -o (vitest, eslint). */
      json?: string;
      /** Sekundy snu przed zakończeniem. */
      sleep?: number;
    }
  >
>;

export function fixture(name: string): string {
  // Próbki powstały w tym repo; ścieżki absolutne podmieniamy na bieżący katalog.
  return fs
    .readFileSync(path.join(FIXTURES, name), "utf8")
    .replaceAll("/home/miro7224/projects/Brain_7224/Monolith", ROOT);
}

const FAKE_BIN = `#!/bin/bash
# Fałszywe npx/npm: zachowanie z plików <narzędzie>.{exit,stdout,stderr,json,sleep} w $FAKE_DIR.
if [ "$(basename "$0")" = "npm" ]; then tool=build; else tool=$1; fi
[ "$tool" = "eslint" ] || [ "$tool" = "tsc" ] || [ "$tool" = "vitest" ] || [ "$tool" = "build" ] || exit 99
printf '%s\\n' "$*" > "$FAKE_DIR/argv-$tool.txt"
out=""
prev=""
for a in "$@"; do
  case "$a" in --outputFile=*) out="\${a#--outputFile=}";; esac
  [ "$prev" = "-o" ] && out="$a"
  prev="$a"
done
[ -f "$FAKE_DIR/$tool.stdout" ] && cat "$FAKE_DIR/$tool.stdout"
[ -f "$FAKE_DIR/$tool.stderr" ] && cat "$FAKE_DIR/$tool.stderr" >&2
[ -n "$out" ] && [ -f "$FAKE_DIR/$tool.json" ] && cp "$FAKE_DIR/$tool.json" "$out"
[ -f "$FAKE_DIR/$tool.sleep" ] && sleep "$(cat "$FAKE_DIR/$tool.sleep")"
exit "$(cat "$FAKE_DIR/$tool.exit" 2>/dev/null || echo 0)"
`;

export type Run = {
  status: number | null;
  stdout: string;
  stderr: string;
  /** Katalog roboczy testu: TMPDIR skryptu (tu powstają `verify-summary-*`). */
  dir: string;
  /** Katalog logów podany w wyniku skryptu (jeśli jest). */
  logdir: string | null;
};

/** Uruchamia skrypt z fałszywymi npx/npm. Każde wywołanie ma własny katalog (testy idą równolegle). */
export function runSummary(args: string[], fake: FakeSpec = {}, timeoutMs = 20000): Run {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vs-test-"));
  const bin = path.join(dir, "bin");
  const data = path.join(dir, "data");
  fs.mkdirSync(bin);
  fs.mkdirSync(data);
  for (const name of ["npx", "npm"]) {
    fs.writeFileSync(path.join(bin, name), FAKE_BIN, { mode: 0o755 });
  }
  for (const [tool, s] of Object.entries(fake)) {
    if (s.exit !== undefined) fs.writeFileSync(path.join(data, `${tool}.exit`), String(s.exit));
    if (s.stdout !== undefined) fs.writeFileSync(path.join(data, `${tool}.stdout`), s.stdout);
    if (s.stderr !== undefined) fs.writeFileSync(path.join(data, `${tool}.stderr`), s.stderr);
    if (s.json !== undefined) fs.writeFileSync(path.join(data, `${tool}.json`), s.json);
    if (s.sleep !== undefined) fs.writeFileSync(path.join(data, `${tool}.sleep`), String(s.sleep));
  }
  const res = spawnSync("python3", ["-I", SCRIPT, ...args], {
    encoding: "utf8",
    cwd: ROOT,
    timeout: timeoutMs,
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_DIR: data, TMPDIR: dir },
  });
  const m = /pełne logi i raporty: (\S+?)\/\{tsc/.exec(res.stdout ?? "");
  return {
    status: res.status,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
    dir,
    logdir: m ? m[1] : null,
  };
}

/** Katalogi `verify-summary-*` powstałe w katalogu testu. */
export function logDirs(run: Run): string[] {
  return fs.readdirSync(run.dir).filter((n) => n.startsWith("verify-summary-"));
}

export function argvOf(run: Run, tool: Tool): string | null {
  const f = path.join(run.dir, "data", `argv-${tool}.txt`);
  return fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim() : null;
}
