// @vitest-environment node
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getLaunch,
  killAllLaunched,
  launchApp,
  setLaunchReady,
  stopApp,
} from "@/lib/launch/registry";

let dir = "";
const strangers: number[] = [];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
async function until(check: () => boolean, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return;
    await sleep(50);
  }
  throw new Error("timeout waiting for condition");
}
const file = (name: string) => path.join(dir, name);
const readPid = (name: string) => Number(fs.readFileSync(file(name), "utf8").trim());

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "launch-"));
});

afterEach(async () => {
  killAllLaunched();
  for (const pid of strangers.splice(0)) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // już nie żyje
    }
  }
  await sleep(100);
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("launch registry", () => {
  it("launchApp starts a process and reports it as started by Monolith and starting", async () => {
    const info = launchApp("a1", "echo $$ > shell.pid; sleep 30", dir);
    expect(info).toMatchObject({ startedByMonolith: true, starting: true, failed: false });
    await until(() => fs.existsSync(file("shell.pid")));
    expect(alive(readPid("shell.pid"))).toBe(true);
    setLaunchReady("a1");
    expect(getLaunch("a1")).toMatchObject({ startedByMonolith: true, starting: false });
  });

  it("a second launchApp for the same id does not start a second process", async () => {
    launchApp("a2", "echo $$ > first.pid; sleep 30", dir);
    await until(() => fs.existsSync(file("first.pid")));
    const info = launchApp("a2", "echo $$ > second.pid; sleep 30", dir);
    expect(info.startedByMonolith).toBe(true);
    await sleep(300);
    expect(fs.existsSync(file("second.pid"))).toBe(false);
  });

  it("stopApp kills the whole process group, including children", async () => {
    launchApp("a3", "sleep 31 & echo $! > child.pid; echo $$ > shell.pid; wait", dir);
    await until(() => fs.existsSync(file("child.pid")) && fs.existsSync(file("shell.pid")));
    const child = readPid("child.pid");
    expect(alive(child)).toBe(true);
    expect(await stopApp("a3")).toBe(true);
    await until(() => !alive(child));
    expect(getLaunch("a3").startedByMonolith).toBe(false);
  });

  it("stopApp for an unknown id returns false and touches no other process", async () => {
    const stranger = spawn("sleep", ["32"], { stdio: "ignore" });
    strangers.push(stranger.pid as number);
    expect(await stopApp("nobody")).toBe(false);
    await sleep(200);
    expect(alive(stranger.pid as number)).toBe(true);
  });

  it("a command that exits with an error is reported as failed with its last lines", async () => {
    launchApp("a5", "echo boom >&2; exit 3", dir);
    await until(() => getLaunch("a5").failed);
    const info = getLaunch("a5");
    expect(info).toMatchObject({ failed: true, startedByMonolith: false, starting: false });
    expect(info.lastLines).toContain("boom");
  });

  it("a failed launch can be started again", async () => {
    launchApp("a6", "exit 2", dir);
    await until(() => getLaunch("a6").failed);
    const info = launchApp("a6", "sleep 30", dir);
    expect(info).toMatchObject({ startedByMonolith: true, starting: true, failed: false });
  });

  it("keeps only the last 10 output lines", async () => {
    launchApp("a7", "for i in $(seq 1 25); do echo line$i; done; exit 1", dir);
    await until(() => getLaunch("a7").failed);
    const { lastLines } = getLaunch("a7");
    expect(lastLines).toHaveLength(10);
    expect(lastLines[0]).toBe("line16");
    expect(lastLines[9]).toBe("line25");
  });

  it("killAllLaunched stops every process group in the registry", async () => {
    launchApp("a8", "sleep 33 & echo $! > child.pid; wait", dir);
    await until(() => fs.existsSync(file("child.pid")));
    const child = readPid("child.pid");
    killAllLaunched();
    await until(() => !alive(child));
  });

  it("starts the command with BROWSER=none so dev servers do not open a browser window", async () => {
    launchApp("a10", 'echo "$BROWSER" > browser.txt; sleep 30', dir);
    await until(() => fs.existsSync(file("browser.txt")));
    expect(fs.readFileSync(file("browser.txt"), "utf8").trim()).toBe("none");
  });

  it("does not leak the Monolith server environment (PORT, NODE_ENV, vault path, NEXT_*) to the app", async () => {
    const saved = { ...process.env };
    process.env.PORT = "3100";
    (process.env as Record<string, string | undefined>).NODE_ENV = "development";
    process.env.NEXUS_VAULT_PATH = "/secret/vault";
    process.env.NEXT_RUNTIME = "nodejs";
    process.env.__NEXT_DEV_SERVER = "1";
    process.env.MONOLITH_TEST_KEEP = "yes";
    try {
      launchApp("a11", "env > env.txt; sleep 30", dir);
      await until(
        () => fs.existsSync(file("env.txt")) && fs.readFileSync(file("env.txt"), "utf8").length > 0
      );
    } finally {
      process.env = saved;
    }
    const keys = fs
      .readFileSync(file("env.txt"), "utf8")
      .split("\n")
      .map((l) => l.split("=")[0]);
    for (const leaked of [
      "PORT",
      "NODE_ENV",
      "NEXUS_VAULT_PATH",
      "NEXT_RUNTIME",
      "__NEXT_DEV_SERVER",
    ]) {
      expect(keys).not.toContain(leaked);
    }
    expect(keys).toContain("MONOLITH_TEST_KEEP");
    expect(keys).toContain("PATH");
  });

  it("a spawn that gets no pid is a failed launch and never signals pid 1 or a negative group", async () => {
    const kill = vi.spyOn(process, "kill").mockImplementation(() => true);
    try {
      const info = launchApp("a12", "true", path.join(dir, "does-not-exist"));
      expect(info).toMatchObject({ startedByMonolith: false, failed: true });
      killAllLaunched();
      await expect(stopApp("a12")).resolves.toBe(false);
      for (const call of kill.mock.calls) {
        expect(Math.abs(Number(call[0]))).toBeGreaterThan(1);
      }
    } finally {
      kill.mockRestore();
    }
  });

  it("a process that exits cleanly disappears from the registry", async () => {
    launchApp("a9", "exit 0", dir);
    await until(() => !getLaunch("a9").startedByMonolith);
    expect(getLaunch("a9")).toMatchObject({ failed: false, startedByMonolith: false });
  });
});
