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

  it("maps service error", async () => {
    mockList.mockImplementation(async () => {
      throw new DomainError("zły", 400);
    });
    expect((await GET()).status).toBe(400);
  });
});
