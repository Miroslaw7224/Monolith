// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError, NotFoundError } from "@/lib/errors";

const mockProbe = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ports/probe", () => ({ isPortListening: mockProbe }));

const mockDir = vi.hoisted(() => vi.fn());
vi.mock("@/lib/launch/app-dir", () => ({ resolveAppDir: mockDir }));

const mockLaunch = vi.hoisted(() => vi.fn());
const mockGetLaunch = vi.hoisted(() => vi.fn());
const mockReady = vi.hoisted(() => vi.fn());
const mockStop = vi.hoisted(() => vi.fn());
vi.mock("@/lib/launch/registry", () => ({
  launchApp: mockLaunch,
  getLaunch: mockGetLaunch,
  setLaunchReady: mockReady,
  stopApp: mockStop,
}));

import { listApps, startApp, stopApp } from "@/contexts/bc_apps/services";
import { setupTempVault } from "../../helpers/tempVault";

const vault = setupTempVault();

const IDLE = { startedByMonolith: false, starting: false, failed: false, lastLines: [] };

const PORTFOLIO = `apps:
  - id: portfolio
    name: Portfolio
    url: http://127.0.0.1:8000
    port: 8000
    icon: P
    dir: ~/projects/Portfolio
    start: npm start
`;

beforeEach(() => {
  mockProbe.mockReset();
  mockDir.mockReset();
  mockLaunch.mockReset();
  mockGetLaunch.mockReset().mockReturnValue(IDLE);
  mockReady.mockReset();
  mockStop.mockReset();
});

describe("apps services: listApps", () => {
  it("sets running from port status for each app", async () => {
    vault.write(
      "Apps/apps.yaml",
      `apps:
  - id: a
    name: A
    url: http://127.0.0.1:3102
    port: 3102
    icon: a
  - id: b
    name: B
    url: http://127.0.0.1:3103
    port: 3103
    icon: b
`
    );
    mockProbe.mockImplementation(async (port: number) => port === 3102);
    const { apps, skipped } = await listApps();
    expect(skipped).toBe(0);
    expect(apps.map((a) => [a.id, a.running])).toEqual([
      ["a", true],
      ["b", false],
    ]);
  });

  it("canStart is true only with dir and start and a valid directory", async () => {
    vault.write(
      "Apps/apps.yaml",
      `apps:
  - id: ok
    name: Ok
    url: http://127.0.0.1:8000
    port: 8000
    dir: ~/projects/Portfolio
    start: npm start
  - id: nodir
    name: NoDir
    url: http://127.0.0.1:8001
    port: 8001
    start: npm start
  - id: badir
    name: BadDir
    url: http://127.0.0.1:8002
    port: 8002
    dir: ~/gone
    start: npm start
`
    );
    mockProbe.mockResolvedValue(false);
    mockDir.mockImplementation((dir: string) =>
      dir === "~/gone" ? { ok: false, reason: "missing" } : { ok: true, path: "/home/x/p" }
    );
    const { apps } = await listApps();
    expect(apps.map((a) => [a.id, a.canStart])).toEqual([
      ["ok", true],
      ["nodir", false],
      ["badir", false],
    ]);
  });

  it("takes launch state from the registry and ends starting when the port listens", async () => {
    vault.write("Apps/apps.yaml", PORTFOLIO);
    mockDir.mockReturnValue({ ok: true, path: "/home/x/p" });
    mockGetLaunch.mockReturnValue({ ...IDLE, startedByMonolith: true, starting: true });
    mockProbe.mockResolvedValue(false);
    expect((await listApps()).apps[0]).toMatchObject({
      startedByMonolith: true,
      starting: true,
      running: false,
    });
    expect(mockReady).not.toHaveBeenCalled();

    mockProbe.mockResolvedValue(true);
    expect((await listApps()).apps[0]).toMatchObject({ starting: false, running: true });
    expect(mockReady).toHaveBeenCalledWith("portfolio");
  });

  it("exposes the last output lines of a failed launch as launchError", async () => {
    vault.write("Apps/apps.yaml", PORTFOLIO);
    mockDir.mockReturnValue({ ok: true, path: "/home/x/p" });
    mockProbe.mockResolvedValue(false);
    mockGetLaunch.mockReturnValue({ ...IDLE, failed: true, lastLines: ["boom"] });
    expect((await listApps()).apps[0].launchError).toEqual(["boom"]);
  });
});

describe("apps services: startApp", () => {
  it("unknown id is a 404 and starts nothing", async () => {
    vault.write("Apps/apps.yaml", PORTFOLIO);
    await expect(startApp("nope")).rejects.toBeInstanceOf(NotFoundError);
    expect(mockLaunch).not.toHaveBeenCalled();
  });

  it("entry without dir or start is a 400 and starts nothing", async () => {
    vault.write(
      "Apps/apps.yaml",
      `apps:\n  - id: x\n    name: X\n    url: http://127.0.0.1:8000\n    port: 8000\n    start: npm start\n`
    );
    await expect(startApp("x")).rejects.toMatchObject({ statusCode: 400 });
    expect(mockLaunch).not.toHaveBeenCalled();
  });

  it("directory rejected by resolveAppDir is a 400 and starts nothing", async () => {
    vault.write("Apps/apps.yaml", PORTFOLIO);
    mockDir.mockReturnValue({ ok: false, reason: "outside-home" });
    const err = await startApp("portfolio").catch((e) => e);
    expect(err).toBeInstanceOf(DomainError);
    expect(err.statusCode).toBe(400);
    expect(mockLaunch).not.toHaveBeenCalled();
  });

  it("port already listening does not start a second copy", async () => {
    vault.write("Apps/apps.yaml", PORTFOLIO);
    mockDir.mockReturnValue({ ok: true, path: "/home/x/p" });
    mockProbe.mockResolvedValue(true);
    const status = await startApp("portfolio");
    expect(status.running).toBe(true);
    expect(mockLaunch).not.toHaveBeenCalled();
  });

  it("valid entry with a free port launches the command in the resolved directory", async () => {
    vault.write("Apps/apps.yaml", PORTFOLIO);
    mockDir.mockReturnValue({ ok: true, path: "/home/x/projects/Portfolio" });
    mockProbe.mockResolvedValue(false);
    mockLaunch.mockReturnValue({ ...IDLE, startedByMonolith: true, starting: true });
    mockGetLaunch.mockReturnValue({ ...IDLE, startedByMonolith: true, starting: true });
    const status = await startApp("portfolio");
    expect(mockLaunch).toHaveBeenCalledWith("portfolio", "npm start", "/home/x/projects/Portfolio");
    expect(status).toMatchObject({ id: "portfolio", starting: true, startedByMonolith: true });
  });
});

describe("apps services: stopApp", () => {
  it("unknown id is a 404 and stops nothing", async () => {
    vault.write("Apps/apps.yaml", PORTFOLIO);
    await expect(stopApp("nope")).rejects.toBeInstanceOf(NotFoundError);
    expect(mockStop).not.toHaveBeenCalled();
  });

  it("reports stopped: false when Monolith did not start the process", async () => {
    vault.write("Apps/apps.yaml", PORTFOLIO);
    mockStop.mockResolvedValue(false);
    expect(await stopApp("portfolio")).toEqual({ stopped: false });
  });

  it("reports stopped: true after stopping its own process", async () => {
    vault.write("Apps/apps.yaml", PORTFOLIO);
    mockStop.mockResolvedValue(true);
    expect(await stopApp("portfolio")).toEqual({ stopped: true });
    expect(mockStop).toHaveBeenCalledWith("portfolio");
  });
});
