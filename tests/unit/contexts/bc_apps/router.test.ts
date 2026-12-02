// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError, NotFoundError } from "@/lib/errors";

const mockList = vi.hoisted(() => vi.fn());
const mockStart = vi.hoisted(() => vi.fn());
const mockStop = vi.hoisted(() => vi.fn());
vi.mock("@/contexts/bc_apps/services", () => ({
  listApps: mockList,
  startApp: mockStart,
  stopApp: mockStop,
}));

import { NextRequest } from "next/server";
import { GET } from "@/app/api/apps/route";
import { POST as START } from "@/app/api/apps/[id]/start/route";
import { POST as STOP } from "@/app/api/apps/[id]/stop/route";

const post = (path: string) => new NextRequest("http://127.0.0.1:3100" + path, { method: "POST" });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  mockList.mockReset();
  mockStart.mockReset();
  mockStop.mockReset();
});

describe("GET /api/apps", () => {
  it("returns DTO list without port and created", async () => {
    mockList.mockResolvedValue({
      apps: [
        {
          id: "design-os",
          name: "Design OS",
          url: "http://127.0.0.1:3102",
          port: 3102,
          icon: "🎨",
          created: "2026-12-02",
          running: true,
          startedByMonolith: false,
          starting: false,
          canStart: false,
        },
      ],
      skipped: 0,
    });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      apps: [
        {
          id: "design-os",
          name: "Design OS",
          url: "http://127.0.0.1:3102",
          icon: "🎨",
          running: true,
          startedByMonolith: false,
          starting: false,
          canStart: false,
        },
      ],
      skipped: 0,
    });
  });

  it("passes start when present and omits the key when absent", async () => {
    const base = {
      name: "X",
      url: "http://127.0.0.1:3000",
      port: 3000,
      icon: "x",
      running: false,
      startedByMonolith: false,
      starting: false,
      canStart: false,
    };
    mockList.mockResolvedValue({
      apps: [
        { ...base, id: "with", start: "bash start.sh" },
        { ...base, id: "without" },
      ],
      skipped: 0,
    });
    const body = await (await GET()).json();
    expect(body.apps[0].start).toBe("bash start.sh");
    expect("start" in body.apps[1]).toBe(false);
  });

  it("passes dir and launch state, and launchError only when defined", async () => {
    const base = {
      name: "X",
      url: "http://127.0.0.1:8000",
      port: 8000,
      icon: "x",
      running: false,
      starting: false,
    };
    mockList.mockResolvedValue({
      apps: [
        {
          ...base,
          id: "failed",
          dir: "~/projects/Portfolio",
          start: "npm start",
          canStart: true,
          startedByMonolith: true,
          launchError: ["boom"],
        },
        { ...base, id: "idle", canStart: false, startedByMonolith: false },
      ],
      skipped: 0,
    });
    const body = await (await GET()).json();
    expect(body.apps[0]).toMatchObject({
      dir: "~/projects/Portfolio",
      canStart: true,
      startedByMonolith: true,
      starting: false,
      launchError: ["boom"],
    });
    expect("launchError" in body.apps[1]).toBe(false);
    expect("dir" in body.apps[1]).toBe(false);
  });

  it("maps service error", async () => {
    mockList.mockImplementation(async () => {
      throw new DomainError("zły", 400);
    });
    expect((await GET()).status).toBe(400);
  });
});

describe("POST /api/apps/{id}/start", () => {
  it("returns the DTO of the started app", async () => {
    mockStart.mockResolvedValue({
      id: "portfolio",
      name: "Portfolio",
      url: "http://127.0.0.1:8000",
      port: 8000,
      icon: "P",
      running: false,
      startedByMonolith: true,
      starting: true,
      canStart: true,
    });
    const res = await START(post("/api/apps/portfolio/start"), ctx("portfolio"));
    expect(res.status).toBe(200);
    expect(mockStart).toHaveBeenCalledWith("portfolio");
    expect(await res.json()).toMatchObject({ id: "portfolio", starting: true });
  });

  it("maps a 404 and a 400 from the service", async () => {
    mockStart.mockRejectedValueOnce(new NotFoundError("brak"));
    expect((await START(post("/api/apps/x/start"), ctx("x"))).status).toBe(404);
    mockStart.mockRejectedValueOnce(new DomainError("zły katalog", 400));
    expect((await START(post("/api/apps/x/start"), ctx("x"))).status).toBe(400);
  });
});

describe("POST /api/apps/{id}/stop", () => {
  it("returns stopped from the service", async () => {
    mockStop.mockResolvedValue({ stopped: false });
    const res = await STOP(post("/api/apps/design-os/stop"), ctx("design-os"));
    expect(res.status).toBe(200);
    expect(mockStop).toHaveBeenCalledWith("design-os");
    expect(await res.json()).toEqual({ stopped: false });
  });

  it("maps a 404 from the service", async () => {
    mockStop.mockRejectedValueOnce(new NotFoundError("brak"));
    expect((await STOP(post("/api/apps/x/stop"), ctx("x"))).status).toBe(404);
  });
});
