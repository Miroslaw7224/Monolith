import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type AppDirReason = "unsupported-path" | "outside-home" | "missing" | "not-a-directory";
export type AppDirResult = { ok: true; path: string } | { ok: false; reason: AppDirReason };

const inMnt = (p: string) => p === "/mnt" || p.startsWith("/mnt/");
const within = (p: string, dir: string) => p === dir || p.startsWith(dir.replace(/\/?$/, "/"));

/**
 * `dir` z `apps.yaml` → bezpieczny katalog roboczy aplikacji (tylko WSL, w katalogu domowym).
 * `~`, `~/…` i ścieżki bezwzględne; względne, `/mnt/…` i wszystko poza domem (także przez `..`
 * i symlinki) jest odrzucane. `home` tylko dla testów; domyślnie `os.homedir()`.
 */
export function resolveAppDir(dir: string, opts: { home?: string } = {}): AppDirResult {
  const raw = dir.trim();
  if (raw === "") return { ok: false, reason: "unsupported-path" };

  const home = opts.home ?? os.homedir();
  let candidate: string;
  if (raw === "~" || raw.startsWith("~/")) {
    candidate = path.posix.normalize(path.posix.join(home, raw.slice(1)));
  } else if (raw.startsWith("/")) {
    candidate = path.posix.normalize(raw);
  } else {
    return { ok: false, reason: "unsupported-path" };
  }
  if (inMnt(candidate)) return { ok: false, reason: "unsupported-path" };

  let real: string;
  let realHome: string;
  try {
    real = fs.realpathSync(candidate);
  } catch {
    return { ok: false, reason: "missing" };
  }
  try {
    realHome = fs.realpathSync(home);
  } catch {
    return { ok: false, reason: "outside-home" };
  }
  if (inMnt(real) || !within(real, realHome)) return { ok: false, reason: "outside-home" };

  try {
    if (!fs.statSync(real).isDirectory()) return { ok: false, reason: "not-a-directory" };
  } catch {
    return { ok: false, reason: "missing" };
  }
  return { ok: true, path: real };
}
