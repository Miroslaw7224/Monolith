// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/lib/errors";

const mockList = vi.hoisted(() => vi.fn());
vi.mock("@/contexts/bc_apps/services", () => ({ listApps: mockList }));

import { GET } from "@/app/api/apps/route";

beforeEach(() => {
  mockList.mockReset();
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
        },
      ],
      skipped: 0,
    });
  });

  it("passes start when present and omits the key when absent", async () => {
    const base = { name: "X", url: "http://127.0.0.1:3000", port: 3000, icon: "x", running: false };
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

  it("maps service error", async () => {
    mockList.mockImplementation(async () => {
      throw new DomainError("zły", 400);
    });
    expect((await GET()).status).toBe(400);
  });
});
