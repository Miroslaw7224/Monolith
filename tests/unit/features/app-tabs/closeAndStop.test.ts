// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { AppDTO } from "@/contexts/bc_apps/schemas";
import { closeAndStop } from "@/src/features/app-tabs/closeAndStop";

const app = (id: string, startedByMonolith: boolean): AppDTO => ({
  id,
  name: id,
  url: "http://127.0.0.1:8000",
  icon: "x",
  running: true,
  startedByMonolith,
  starting: false,
  canStart: true,
});

describe("closeAndStop", () => {
  it("stops the server and closes the tab when Monolith started the app", () => {
    const apiFetch = vi.fn().mockResolvedValue({ ok: true });
    const closeTab = vi.fn();
    closeAndStop([app("portfolio", true)], "portfolio", apiFetch, closeTab);
    expect(apiFetch).toHaveBeenCalledWith("/api/apps/portfolio/stop", { method: "POST" });
    expect(closeTab).toHaveBeenCalledWith("portfolio");
  });

  it("only closes the tab, without any request, when Monolith did not start the app", () => {
    const apiFetch = vi.fn();
    const closeTab = vi.fn();
    closeAndStop([app("design-os", false)], "design-os", apiFetch, closeTab);
    expect(apiFetch).not.toHaveBeenCalled();
    expect(closeTab).toHaveBeenCalledWith("design-os");
  });

  it("closes the tab even when the stop request fails", async () => {
    const apiFetch = vi.fn().mockRejectedValue(new Error("offline"));
    const closeTab = vi.fn();
    closeAndStop([app("portfolio", true)], "portfolio", apiFetch, closeTab);
    expect(closeTab).toHaveBeenCalledWith("portfolio");
    await Promise.resolve();
  });
});
