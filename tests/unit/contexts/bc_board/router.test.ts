// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { DomainError } from "@/lib/errors";

const svc = vi.hoisted(() => ({
  listBoards: vi.fn(),
  getBoard: vi.fn(),
  createBoard: vi.fn(),
  saveBoard: vi.fn(),
  renameBoard: vi.fn(),
  deleteBoard: vi.fn(),
}));
vi.mock("@/contexts/bc_board/services", () => svc);

import { GET as LIST, POST } from "@/app/api/boards/route";
import { GET, PUT, PATCH, DELETE } from "@/app/api/boards/[id]/route";

const tile = { id: "t1", title: "A", note: "", x: 0, y: 0, w: 240, h: 120, frame: null };
const meta = { id: "b1", title: "Plan", createdAt: "c", updatedAt: "u" };
const stored = { ...meta, tiles: [tile], frames: [], edges: [] };
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

function req(method: string, body?: unknown): NextRequest {
  return new NextRequest("http://localhost/api/boards", {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("/api/boards", () => {
  it("GET lists summaries", async () => {
    svc.listBoards.mockResolvedValue([{ id: "b1", title: "Plan", updatedAt: "u" }]);
    const res = await LIST();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: "b1", title: "Plan", updatedAt: "u" }]);
  });

  it("POST creates with a trimmed title", async () => {
    svc.createBoard.mockResolvedValue({ ...meta, tiles: [], frames: [], edges: [] });
    const res = await POST(req("POST", { title: " Plan " }));
    expect(res.status).toBe(201);
    expect(svc.createBoard).toHaveBeenCalledWith("Plan");
    expect(await res.json()).toEqual({
      id: "b1",
      title: "Plan",
      updatedAt: "u",
      tiles: [],
      frames: [],
      edges: [],
    });
  });

  it("POST rejects a blank title", async () => {
    const res = await POST(req("POST", { title: "  " }));
    expect(res.status).toBe(400);
    expect(svc.createBoard).not.toHaveBeenCalled();
  });
});

describe("/api/boards/[id]", () => {
  it("GET returns the board", async () => {
    svc.getBoard.mockResolvedValue(stored);
    const res = await GET(req("GET"), ctx("b1"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      id: "b1",
      title: "Plan",
      updatedAt: "u",
      tiles: [tile],
      frames: [],
      edges: [],
    });
  });

  it("GET 404 for an unknown board", async () => {
    svc.getBoard.mockResolvedValue(null);
    expect((await GET(req("GET"), ctx("nope"))).status).toBe(404);
  });

  it("GET 400 for corrupt content", async () => {
    svc.getBoard.mockResolvedValue({ ...stored, tiles: [{ ...tile, w: 10 }] });
    const res = await GET(req("GET"), ctx("b1"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Tile or frame is too small" });
  });

  it("PUT saves normalized content", async () => {
    svc.saveBoard.mockImplementation(async (_id: string, board: object) => ({ ...meta, ...board }));
    const res = await PUT(
      req("PUT", { tiles: [{ ...tile, title: " A " }], frames: [], edges: [] }),
      ctx("b1")
    );
    expect(res.status).toBe(200);
    expect(svc.saveBoard).toHaveBeenCalledWith("b1", { tiles: [tile], frames: [], edges: [] });
    expect((await res.json()).title).toBe("Plan");
  });

  it("PUT 400 for a too small tile and does not save", async () => {
    const res = await PUT(
      req("PUT", { tiles: [{ ...tile, w: 10 }], frames: [], edges: [] }),
      ctx("b1")
    );
    expect(res.status).toBe(400);
    expect(svc.saveBoard).not.toHaveBeenCalled();
  });

  it("PUT/PATCH/DELETE 404 for an unknown board", async () => {
    svc.saveBoard.mockRejectedValue(new DomainError("Board not found", 404));
    svc.renameBoard.mockRejectedValue(new DomainError("Board not found", 404));
    svc.deleteBoard.mockRejectedValue(new DomainError("Board not found", 404));
    expect((await PUT(req("PUT", { tiles: [], frames: [], edges: [] }), ctx("x"))).status).toBe(
      404
    );
    expect((await PATCH(req("PATCH", { title: "X" }), ctx("x"))).status).toBe(404);
    expect((await DELETE(req("DELETE"), ctx("x"))).status).toBe(404);
  });

  it("PATCH renames", async () => {
    svc.renameBoard.mockResolvedValue({ ...stored, title: "Nowa" });
    const res = await PATCH(req("PATCH", { title: " Nowa " }), ctx("b1"));
    expect(res.status).toBe(200);
    expect(svc.renameBoard).toHaveBeenCalledWith("b1", "Nowa");
    expect((await res.json()).title).toBe("Nowa");
  });

  it("DELETE returns 204", async () => {
    svc.deleteBoard.mockResolvedValue(undefined);
    const res = await DELETE(req("DELETE"), ctx("b1"));
    expect(res.status).toBe(204);
    expect(svc.deleteBoard).toHaveBeenCalledWith("b1");
  });
});
