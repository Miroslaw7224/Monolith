import { afterEach, describe, expect, it, vi } from "vitest";
import { syncSkillNotesOnStart } from "@/src/lib/skillNotesSync";

describe("syncSkillNotesOnStart", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("woła POST na /api/cockpit/skill-notes", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    await syncSkillNotesOnStart();

    expect(fetchMock).toHaveBeenCalledWith("/api/cockpit/skill-notes", { method: "POST" });
  });

  it("połyka odrzucony fetch", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));

    await expect(syncSkillNotesOnStart()).resolves.toBeUndefined();
  });
});
