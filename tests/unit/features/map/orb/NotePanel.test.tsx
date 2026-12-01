import React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MapGraphDto } from "@/contexts/bc_map/schemas";
import { toOrbGraph } from "@/src/features/map/orb/model";
import { NotePanel } from "@/src/features/map/orb/NotePanel";
import i18n from "@/src/i18n";

afterEach(() => cleanup());

const dto: MapGraphDto = {
  clusters: [
    {
      id: "nexus",
      label: "NEXUS",
      group: "projects",
      size: 1,
      projectId: "nexus",
      owner: "personal",
    },
    { id: "knowledge:testing", label: "testing", group: "knowledge", size: 2 },
  ],
  nodes: [
    {
      id: "Knowledge/a",
      label: "Alfa",
      cluster: "knowledge:testing",
      links: 1,
      categories: ["testing"],
      type: "tool",
      words: 10,
    },
    {
      id: "Knowledge/b",
      label: "Beta",
      cluster: "knowledge:testing",
      links: 1,
      categories: ["testing"],
      words: 10,
    },
    {
      id: "Projects/nexus/index",
      label: "Index",
      cluster: "nexus",
      links: 0,
      categories: [],
      words: 1,
    },
  ],
  edges: [
    { from: "Knowledge/a", to: "Knowledge/b", weight: 1, type: "link" },
    { from: "Knowledge/a", to: "nexus", weight: 1, type: "project" },
  ],
  clusterEdges: [],
  tiles: {
    neurons: { total: 3, knowledge: 2, ai2030: 0, projects: 1 },
    dependencies: 0,
    blockers: null,
  },
  tools: [{ id: "r1", label: "Supabase", url: "https://supabase.com/" }],
  warnings: [],
};
const g = toOrbGraph(dto);

const props = () => ({
  graph: g,
  onJump: vi.fn(),
  onSelectProject: vi.fn(),
  onSelectSkillGroup: vi.fn(),
  onPreviewNote: vi.fn(),
  onPreviewSkill: vi.fn(),
  onOpenProject: vi.fn(),
  onPreviewBrain: vi.fn(),
  onClose: vi.fn(),
});

describe("NotePanel", () => {
  it("notatka: tytuł, kategoria, typ, fragment, linki i projekty", async () => {
    const p = props();
    const user = userEvent.setup();
    render(
      <NotePanel
        {...p}
        target={{ kind: "note", index: 0 }}
        loadExcerpt={async () => ({ excerpt: "Treść alfy" })}
      />
    );
    expect(screen.getByRole("heading", { name: "Alfa" })).toBeInTheDocument();
    expect(screen.getByText("testing")).toBeInTheDocument();
    expect(screen.getByText("typ: tool")).toBeInTheDocument();
    expect(await screen.findByText("Treść alfy")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Beta" }));
    expect(p.onJump).toHaveBeenCalledWith(1);
    await user.click(screen.getByRole("button", { name: "NEXUS" }));
    expect(p.onSelectProject).toHaveBeenCalledWith("nexus");
    await user.click(screen.getByRole("button", { name: "Podgląd" }));
    expect(p.onPreviewNote).toHaveBeenCalledWith("Knowledge/a", "Alfa");
  });

  it("projekt etatowy: komunikat zamiast treści i bez podglądu", async () => {
    render(
      <NotePanel
        {...props()}
        target={{ kind: "note", index: 1 }}
        loadExcerpt={async () => ({ excerpt: null, hidden: "work" })}
      />
    );
    expect(await screen.findByText(/Projekt firmowy/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Podgląd" })).toBeNull();
  });

  it("błąd wczytania: komunikat", async () => {
    render(
      <NotePanel
        {...props()}
        target={{ kind: "note", index: 1 }}
        loadExcerpt={() => Promise.reject(new Error("x"))}
      />
    );
    await waitFor(() =>
      expect(screen.getByText("Nie udało się wczytać fragmentu.")).toBeInTheDocument()
    );
  });

  it("projekt: pliki i otwarcie karty projektu", async () => {
    const p = props();
    const user = userEvent.setup();
    render(<NotePanel {...p} target={{ kind: "project", id: "nexus" }} loadExcerpt={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Index" }));
    expect(p.onPreviewNote).toHaveBeenCalledWith("Projects/nexus/index", "Index");
    await user.click(screen.getByRole("button", { name: "Otwórz projekt" }));
    expect(p.onOpenProject).toHaveBeenCalledWith("nexus");
  });

  it("projekt etatowy: pliki bez podglądu", () => {
    const work = toOrbGraph({
      ...dto,
      clusters: dto.clusters.map((c) => (c.id === "nexus" ? { ...c, owner: "work" as const } : c)),
    });
    render(
      <NotePanel
        {...props()}
        graph={work}
        target={{ kind: "project", id: "nexus" }}
        loadExcerpt={vi.fn()}
      />
    );
    expect(screen.getByText("Index")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Index" })).toBeNull();
  });

  it("Zamknij woła onClose", async () => {
    const p = props();
    const user = userEvent.setup();
    render(<NotePanel {...p} target={{ kind: "skills" }} loadExcerpt={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Zamknij" }));
    expect(p.onClose).toHaveBeenCalled();
  });

  const skillsGraph = toOrbGraph({
    ...dto,
    skills: [
      {
        id: "skill:testy",
        label: "testy",
        skills: [
          { slug: "tdd", name: "TDD", summary: "Najpierw test", projects: ["nexus", "ghost"] },
          { slug: "e2e", name: "E2E", summary: "Playwright", projects: [] },
        ],
        projects: [{ id: "nexus", weight: 1 }],
      },
    ],
  });

  it("panel kategorii skilli: tytuł, liczba, skille, chip znanego projektu", async () => {
    const p = props();
    render(
      <NotePanel
        {...p}
        graph={skillsGraph}
        target={{ kind: "skillGroup", id: "skill:testy" }}
        loadExcerpt={vi.fn()}
      />
    );
    expect(screen.getByRole("heading", { name: "testy" })).toBeInTheDocument();
    expect(screen.getByText("2 skilli")).toBeInTheDocument();
    expect(screen.getByText("Najpierw test")).toBeInTheDocument();
    expect(screen.queryByText("ghost")).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "NEXUS" }));
    expect(p.onSelectProject).toHaveBeenCalledWith("nexus");
    await user.click(screen.getByRole("button", { name: "TDD" }));
    expect(p.onPreviewSkill).toHaveBeenCalledWith("tdd", "TDD");
  });

  it("zakładka Skille: lista kategorii, klik wybiera kategorię", async () => {
    const p = props();
    render(
      <NotePanel {...p} graph={skillsGraph} target={{ kind: "skills" }} loadExcerpt={vi.fn()} />
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "testy (2)" }));
    expect(p.onSelectSkillGroup).toHaveBeenCalledWith("skill:testy");
  });

  describe("mózg", () => {
    const brainGraph = (links: NonNullable<MapGraphDto["brain"]>["links"]) =>
      toOrbGraph({
        ...dto,
        skills: [
          {
            id: "skill:testy",
            label: "testy",
            skills: [{ slug: "tdd", name: "TDD", summary: "x", projects: [] }],
            projects: [],
          },
        ],
        brain: { path: "NEXUS/CLAUDE.global.md", links },
      });
    const full = brainGraph([
      { kind: "project", id: "nexus" },
      { kind: "skill", slug: "tdd", groupId: "skill:testy" },
      { kind: "note", id: "Knowledge/a" },
      { kind: "leaf", label: "AGENTS.md" },
    ]);

    afterEach(async () => {
      await i18n.changeLanguage("pl");
    });

    it("sekcje i akcje", async () => {
      const p = props();
      const user = userEvent.setup();
      render(<NotePanel {...p} graph={full} target={{ kind: "brain" }} loadExcerpt={vi.fn()} />);
      expect(screen.getByRole("heading", { name: "CLAUDE.md · mózg" })).toBeInTheDocument();
      expect(screen.getByText("NEXUS/CLAUDE.global.md")).toBeInTheDocument();
      for (const h of ["Projekty", "Skille", "Notatki", "Pliki"]) {
        expect(screen.getByRole("heading", { name: h })).toBeInTheDocument();
      }
      expect(screen.getByText("AGENTS.md")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "NEXUS" }));
      expect(p.onSelectProject).toHaveBeenCalledWith("nexus");
      await user.click(screen.getByRole("button", { name: "testy" }));
      expect(p.onSelectSkillGroup).toHaveBeenCalledWith("skill:testy");
      await user.click(screen.getByRole("button", { name: "Alfa" }));
      expect(p.onJump).toHaveBeenCalledWith(0);
      await user.click(screen.getByRole("button", { name: "Podgląd" }));
      expect(p.onPreviewBrain).toHaveBeenCalledTimes(1);
    });

    it("same liście: puste sekcje ukryte", () => {
      const g = brainGraph([{ kind: "leaf", label: "AGENTS.md" }]);
      render(<NotePanel {...props()} graph={g} target={{ kind: "brain" }} loadExcerpt={vi.fn()} />);
      expect(screen.getByRole("heading", { name: "Pliki" })).toBeInTheDocument();
      for (const h of ["Projekty", "Skille", "Notatki"]) {
        expect(screen.queryByRole("heading", { name: h })).toBeNull();
      }
    });

    it("bez linków: komunikat", () => {
      const g = brainGraph([]);
      render(<NotePanel {...props()} graph={g} target={{ kind: "brain" }} loadExcerpt={vi.fn()} />);
      expect(
        screen.getByText("Mózg nie wskazuje jeszcze projektów, skilli ani notatek.")
      ).toBeInTheDocument();
    });

    it("wersja EN", async () => {
      await i18n.changeLanguage("en");
      render(
        <NotePanel {...props()} graph={full} target={{ kind: "brain" }} loadExcerpt={vi.fn()} />
      );
      expect(screen.getByRole("heading", { name: "CLAUDE.md · brain" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Notes" })).toBeInTheDocument();
    });
  });
});
