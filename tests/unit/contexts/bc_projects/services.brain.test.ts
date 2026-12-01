// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RegistryEntry } from "@/contexts/bc_projects/models";

const mockRegistry = vi.hoisted(() => vi.fn());
const mockRules = vi.hoisted(() => vi.fn());

vi.mock("@/contexts/bc_projects/repositories", async (orig) => ({
  ...(await orig<typeof import("@/contexts/bc_projects/repositories")>()),
  readRegistry: mockRegistry,
  readRepoRules: mockRules,
}));

import { readBrainFile } from "@/contexts/bc_projects/services";

function makeEntry(id: string): RegistryEntry {
  return {
    id,
    name: id,
    status: "active",
    priority: "high",
    folder: `Projects/${id}/`,
    localPath: `~/projects/${id}`,
    owner: "personal",
  };
}

const nexus = makeEntry("nexus");

beforeEach(() => {
  vi.clearAllMocks();
  mockRegistry.mockReturnValue({ entries: [nexus], warnings: [] });
});

describe("readBrainFile", () => {
  it("brak wpisu nexus: missing, plik nieczytany", () => {
    mockRegistry.mockReturnValue({ entries: [makeEntry("inny")], warnings: [] });
    expect(readBrainFile()).toEqual({ ok: false, reason: "missing" });
    expect(mockRules).not.toHaveBeenCalled();
  });

  it("nexus i plik odczytany: tekst, czytany jako CLAUDE.global.md", () => {
    mockRules.mockReturnValue({ ok: true, text: "T" });
    expect(readBrainFile()).toEqual({ ok: true, text: "T" });
    expect(mockRules).toHaveBeenCalledWith(nexus, "CLAUDE.global.md");
  });

  it.each([["no-file"], ["not-a-repo"], ["unsupported-path"], ["outside-home"], ["missing"]])(
    "powód %s: missing",
    (reason) => {
      mockRules.mockReturnValue({ ok: false, reason });
      expect(readBrainFile()).toEqual({ ok: false, reason: "missing" });
    }
  );

  it("unsafe-file: unsafe", () => {
    mockRules.mockReturnValue({ ok: false, reason: "unsafe-file" });
    expect(readBrainFile()).toEqual({ ok: false, reason: "unsafe" });
  });
});
