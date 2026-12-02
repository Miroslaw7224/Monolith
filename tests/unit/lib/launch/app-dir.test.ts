// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveAppDir } from "@/lib/launch/app-dir";

let base = "";
let home = "";

beforeEach(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "app-dir-")));
  home = path.join(base, "home");
  fs.mkdirSync(path.join(home, "projects"), { recursive: true });
});

afterEach(() => {
  fs.rmSync(base, { recursive: true, force: true });
});

describe("resolveAppDir", () => {
  it("accepts an existing directory under ~ and returns its realpath", () => {
    fs.mkdirSync(path.join(home, "projects", "app"));
    expect(resolveAppDir("~/projects/app", { home })).toEqual({
      ok: true,
      path: path.join(home, "projects", "app"),
    });
  });

  it("accepts an absolute path inside ~/projects", () => {
    fs.mkdirSync(path.join(home, "projects", "abs"));
    expect(resolveAppDir(path.join(home, "projects", "abs"), { home })).toEqual({
      ok: true,
      path: path.join(home, "projects", "abs"),
    });
  });

  it("rejects a missing directory", () => {
    expect(resolveAppDir("~/projects/nope", { home })).toEqual({ ok: false, reason: "missing" });
  });

  it("rejects a file instead of a directory", () => {
    fs.writeFileSync(path.join(home, "projects", "file"), "x");
    expect(resolveAppDir("~/projects/file", { home })).toEqual({
      ok: false,
      reason: "not-a-directory",
    });
  });

  it("rejects .. escaping home and absolute paths outside home", () => {
    fs.mkdirSync(path.join(base, "outside"));
    expect(resolveAppDir("~/../outside", { home })).toEqual({ ok: false, reason: "outside-home" });
    expect(resolveAppDir(path.join(base, "outside"), { home })).toEqual({
      ok: false,
      reason: "outside-home",
    });
  });

  it("rejects a symlink inside home that points outside home", () => {
    fs.mkdirSync(path.join(base, "outside"));
    fs.symlinkSync(path.join(base, "outside"), path.join(home, "projects", "link"));
    expect(resolveAppDir("~/projects/link", { home })).toEqual({
      ok: false,
      reason: "outside-home",
    });
  });

  it("rejects a directory inside home but outside ~/projects", () => {
    fs.mkdirSync(path.join(home, "other"));
    expect(resolveAppDir("~/other", { home })).toEqual({ ok: false, reason: "outside-projects" });
    expect(resolveAppDir("~", { home })).toEqual({ ok: false, reason: "outside-projects" });
  });

  it("rejects /mnt paths, relative paths and empty input", () => {
    expect(resolveAppDir("/mnt/c/x", { home })).toEqual({ ok: false, reason: "unsupported-path" });
    expect(resolveAppDir("relative/dir", { home })).toEqual({
      ok: false,
      reason: "unsupported-path",
    });
    expect(resolveAppDir("  ", { home })).toEqual({ ok: false, reason: "unsupported-path" });
  });
});
