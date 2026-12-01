// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/lib/errors";

const mockGetGraph = vi.hoisted(() => vi.fn());
const mockGetAgents = vi.hoisted(() => vi.fn());
const mockGetNotePreview = vi.hoisted(() => vi.fn());
const mockGetBrainBody = vi.hoisted(() => vi.fn());

vi.mock("@/contexts/bc_map/services", () => ({
  getGraph: mockGetGraph,
  getAgents: mockGetAgents,
  getNotePreview: mockGetNotePreview,
  getBrainBody: mockGetBrainBody,
}));

import { GET as graphGET } from "@/app/api/map/graph/route";
import { GET as agentsGET } from "@/app/api/map/agents/route";
import { GET as noteGET } from "@/app/api/map/note/route";
import { GET as brainGET } from "@/app/api/map/brain/route";
import { NextRequest } from "next/server";
import { NotFoundError } from "@/lib/errors";

beforeEach(() => {
  mockGetGraph.mockReset();
  mockGetAgents.mockReset();
  mockGetNotePreview.mockReset();
  mockGetBrainBody.mockReset();
});

describe("GET /api/map/graph", () => {
  it("zwraca graf jako DTO", async () => {
    mockGetGraph.mockResolvedValue({
      clusters: [],
      nodes: [
        {
          id: "Knowledge/a",
          label: "A",
          cluster: "knowledge:x",
          links: 0,
          categories: [],
          words: 0,
        },
      ],
      edges: [],
      clusterEdges: [],
      tiles: { neurons: { total: 1, knowledge: 0, ai2030: 0, projects: 1 }, dependencies: 0 },
      tools: [],
      skills: [],
      warnings: [],
    });
    const res = await graphGET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.nodes).toHaveLength(1);
    expect(body.clusters).toEqual([]);
    expect(body.tiles.blockers).toBeNull();
  });

  it("błąd domeny mapuje na jego status", async () => {
    mockGetGraph.mockRejectedValue(new DomainError("boom", 400));
    const res = await graphGET();
    expect(res.status).toBe(400);
  });
});

describe("GET /api/map/agents", () => {
  it("zwraca agentów i available", async () => {
    mockGetAgents.mockReturnValue({
      available: true,
      agents: [{ address: "t1", label: "claude-code", state: "live" }],
    });
    const res = await agentsGET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      available: true,
      agents: [{ address: "t1", label: "claude-code", state: "live" }],
    });
  });
});

describe("GET /api/map/note", () => {
  const req = (q: string) => new NextRequest(`http://localhost/api/map/note${q}`);

  it("brak albo pusty id → 400, serwis nie jest wołany", async () => {
    expect((await noteGET(req(""))).status).toBe(400);
    expect((await noteGET(req("?id=%20"))).status).toBe(400);
    expect(mockGetNotePreview).not.toHaveBeenCalled();
  });

  it("zwraca fragment jako DTO", async () => {
    mockGetNotePreview.mockReturnValue({ id: "Knowledge/a", excerpt: "tekst", body: "# T\ntekst" });
    const res = await noteGET(req("?id=Knowledge%2Fa"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "Knowledge/a", excerpt: "tekst", body: "# T\ntekst" });
    expect(mockGetNotePreview).toHaveBeenCalledWith("Knowledge/a");
  });

  it("NotFoundError → 404", async () => {
    mockGetNotePreview.mockImplementation(() => {
      throw new NotFoundError("brak");
    });
    expect((await noteGET(req("?id=Work%2Fx"))).status).toBe(404);
  });
});

describe("GET /api/map/brain", () => {
  it("zwraca treść mózgu jako DTO", async () => {
    mockGetBrainBody.mockReturnValue({ body: "T" });
    const res = await brainGET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ body: "T" });
  });

  it("brak pliku → 404 bez ścieżki z $HOME w odpowiedzi", async () => {
    mockGetBrainBody.mockImplementation(() => {
      throw new NotFoundError("Mapa: brak pliku mózgu");
    });
    const res = await brainGET();
    expect(res.status).toBe(404);
    expect(JSON.stringify(await res.json())).not.toContain("/home");
  });
});
