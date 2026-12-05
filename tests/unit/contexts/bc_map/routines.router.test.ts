// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetRoutines = vi.hoisted(() => vi.fn());

vi.mock("@/contexts/bc_map/services", () => ({ getRoutines: mockGetRoutines }));

import { GET } from "@/app/api/map/routines/route";
import { RoutinesDtoSchema } from "@/contexts/bc_map/schemas";

beforeEach(() => mockGetRoutines.mockReset());

describe("GET /api/map/routines", () => {
  it("zwraca DTO zgodne ze schematem i przekazuje refresh", async () => {
    mockGetRoutines.mockResolvedValue({
      items: [
        {
          id: "builtin:szlify-skilli",
          name: "Szlify skilli",
          kind: "app",
          source: "builtin",
          status: "active",
          schedule: { type: "onAppOpen" },
          days: null,
          tokens: { state: "none" },
          note: null,
          skill: null,
        },
      ],
      skipped: 2,
      registryError: false,
      totalTokensPerWeek: 0,
    });
    const res = await GET(new NextRequest("http://x/api/map/routines?refresh=1"));
    expect(res.status).toBe(200);
    const body = RoutinesDtoSchema.parse(await res.json());
    expect(body.routines).toHaveLength(1);
    expect(body.skipped).toBe(2);
    expect(mockGetRoutines).toHaveBeenCalledWith({ refresh: true });
  });

  it("zły parametr refresh to 400", async () => {
    const res = await GET(new NextRequest("http://x/api/map/routines?refresh=tak"));
    expect(res.status).toBe(400);
    expect(mockGetRoutines).not.toHaveBeenCalled();
  });
});
