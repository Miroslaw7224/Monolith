import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { DiagnosticsView } from "@/src/features/diagnostics/DiagnosticsView";

afterEach(() => {
  cleanup();
});

const PORTS = {
  generatedAt: "2026-11-17T10:00:00.000Z",
  sources: { wsl: { ok: true }, windows: { ok: true } },
  ports: [],
  groups: [],
};

const COMMITS = {
  from: "2026-11-11",
  to: "2026-11-13",
  available: true,
  total: 7,
  totalPrs: 1,
  days: [
    { date: "2026-11-11", total: 0, prs: 0, projects: [] },
    {
      date: "2026-11-12",
      total: 5,
      prs: 1,
      projects: [
        { projectId: "nexus", name: "NEXUS", count: 4 },
        { projectId: "monolith", name: "Monolith", count: 1 },
      ],
    },
    {
      date: "2026-11-13",
      total: 2,
      prs: 0,
      projects: [{ projectId: "nexus", name: "NEXUS", count: 2 }],
    },
  ],
};

const REVIEWS = {
  from: "2026-11-13",
  to: "2026-11-13",
  available: true,
  approved: 1,
  comments: 0,
  prs: 1,
  days: [{ date: "2026-11-13", approved: 1, comments: 0 }],
};

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

function fetchWith(commits: () => Promise<Response>) {
  return vi.fn().mockImplementation((url: string) => {
    if (url.startsWith("/api/cockpit/commits")) return commits();
    if (url.startsWith("/api/cockpit/review-history")) return json(REVIEWS);
    return json(PORTS);
  });
}

describe("karta Stan: sekcja Statystyki", () => {
  it("ma nagłówek Stan, sekcję Statystyki nad sekcją Porty", async () => {
    render(<DiagnosticsView apiFetch={fetchWith(() => json(COMMITS))} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Stan");
    const stats = screen.getByRole("heading", { name: "Statystyki" });
    const ports = screen.getByRole("heading", { name: "Porty" });
    expect(stats.compareDocumentPosition(ports) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await screen.findByRole("region", { name: "Historia review" })).toBeInTheDocument();
  });

  it("historia commitów: słupki dzień po dniu z sumą i podziałem na projekty (K8)", async () => {
    const apiFetch = fetchWith(() => json(COMMITS));
    render(<DiagnosticsView apiFetch={apiFetch} />);
    const panel = await screen.findByRole("region", { name: "Historia commitów" });
    expect(panel).toHaveTextContent("7 commitów · 1 PR w 3 dni");
    expect(apiFetch).toHaveBeenCalledWith("/api/cockpit/commits?days=7");
    const bars = within(panel).getAllByRole("img");
    expect(bars).toHaveLength(3);
    expect(bars[0]).toHaveAccessibleName("11 listopada: brak commitów");
    expect(bars[1]).toHaveAccessibleName("12 listopada: 5 commitów (NEXUS 4, Monolith 1), 1 PR");
    expect(bars[2]).toHaveAccessibleName("13 listopada: 2 commity (NEXUS 2)");
  });

  it("liczba commitów i liczba PR mają osobne znaczniki kolorów", async () => {
    render(<DiagnosticsView apiFetch={fetchWith(() => json(COMMITS))} />);
    const panel = await screen.findByRole("region", { name: "Historia commitów" });
    expect(panel.querySelectorAll(".kok-history__commit-value")).toHaveLength(3);
    expect(panel.querySelectorAll(".kok-history__pr-value")).toHaveLength(1);
  });

  it("bez dostępnych repo albo przy błędzie API panelu commitów nie ma, reszta działa", async () => {
    const { unmount } = render(
      <DiagnosticsView
        apiFetch={fetchWith(() => json({ ...COMMITS, available: false, total: 0, days: [] }))}
      />
    );
    await screen.findByRole("region", { name: "Historia review" });
    expect(screen.queryByRole("region", { name: "Historia commitów" })).not.toBeInTheDocument();
    unmount();

    render(<DiagnosticsView apiFetch={fetchWith(() => json({}, 500))} />);
    await screen.findByRole("region", { name: "Historia review" });
    expect(screen.queryByRole("region", { name: "Historia commitów" })).not.toBeInTheDocument();
  });
});
