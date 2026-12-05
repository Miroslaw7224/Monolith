import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RoutineDto, RoutinesDto } from "@/contexts/bc_map/schemas";
import { RoutinesView } from "@/src/features/map/orb/RoutinesView";

afterEach(() => cleanup());

const row = (id: string, name: string, over: Partial<RoutineDto> = {}): RoutineDto => ({
  id,
  name,
  kind: "app",
  source: "registry",
  status: "active",
  schedule: { type: "text", text: "co 5 minut" },
  days: null,
  tokens: { state: "unknown" },
  note: null,
  skill: null,
  ...over,
});

const DATA: RoutinesDto = {
  routines: [
    row("reminder:audyt", "Audyt workspace", {
      kind: "reminder",
      source: "reminder",
      schedule: { type: "every", n: 1, unit: "m", next: "2027-01-03" },
      tokens: { state: "count", perWeek: 854_800 },
    }),
    row("builtin:szlify", "Szlify skilli", {
      source: "builtin",
      schedule: { type: "onAppOpen" },
      tokens: { state: "none" },
    }),
    row("registry:sync", "Synchronizacja NEXUS", {
      kind: "system",
      days: ["mon", "fri"],
      tokens: { state: "none" },
    }),
    row("registry:hak", "Stary hak", { kind: "hook", status: "paused" }),
  ],
  skipped: 0,
  registryError: false,
  totalTokensPerWeek: 854_800,
};

const props = { error: false, leaving: false, onRefresh: vi.fn() };

describe("RoutinesView", () => {
  it("pokazuje sumę tokenów w nagłówku i tokeny w wierszach w trzech stanach", async () => {
    render(<RoutinesView {...props} data={DATA} />);
    await userEvent.click(screen.getByRole("button", { name: /Wszystkie/ }));
    expect(screen.getByTestId("routines-summary").textContent).toContain("854,8k");
    const rows = screen.getAllByTestId("routine-row");
    expect(within(rows[0]).getByText("Audyt workspace")).toBeTruthy();
    expect(within(rows[0]).getByTestId("routine-tokens").textContent).toContain("854,8k tok/tydz.");
    expect(within(rows[1]).getByTestId("routine-tokens").textContent).toBe("bez modelu");
    const unknown = within(rows[3]).getByTestId("routine-tokens");
    expect(unknown.textContent).toBe("—");
    expect(unknown.getAttribute("title")).toBeTruthy();
  });

  it("pokazuje harmonogram z danych i skróty dni", () => {
    render(<RoutinesView {...props} data={DATA} />);
    expect(screen.getByText(/co 1 mies\./)).toBeTruthy();
    expect(screen.getByText(/2027-01-03/)).toBeTruthy();
    expect(screen.getByText(/przy pierwszym otwarciu/)).toBeTruthy();
    const days = screen.getByTestId("routine-days-registry:sync");
    // Zawsze siedem dni; podświetlone są tylko te z rejestru.
    expect(days.querySelectorAll("span")).toHaveLength(7);
    expect([...days.querySelectorAll(".is-on")].map((d) => d.textContent)).toEqual(["Pn", "Pt"]);
  });

  it("filtry zmieniają listę: domyślnie Aktywne, Wstrzymane pokazuje stary hak", async () => {
    render(<RoutinesView {...props} data={DATA} />);
    expect(screen.getAllByTestId("routine-row")).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: /Wstrzymane/ }));
    const rows = screen.getAllByTestId("routine-row");
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByText("Stary hak")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /Wszystkie/ }));
    expect(screen.getAllByTestId("routine-row")).toHaveLength(4);
  });

  it("sortowanie po nazwie zmienia kolejność", async () => {
    render(<RoutinesView {...props} data={DATA} />);
    await userEvent.click(screen.getByRole("button", { name: "Nazwa" }));
    const names = screen
      .getAllByTestId("routine-row")
      .map((r) => r.querySelector(".orb-routinesview__name")?.textContent);
    expect(names).toEqual(["Audyt workspace", "Synchronizacja NEXUS", "Szlify skilli"]);
  });

  it("stany: ładowanie, błąd, pusta lista i ostrzeżenie o zepsutym rejestrze", () => {
    const { rerender } = render(<RoutinesView {...props} data={null} />);
    expect(screen.getByText(/Wczytywanie/)).toBeTruthy();
    rerender(<RoutinesView {...props} data={null} error />);
    expect(screen.getByRole("alert")).toBeTruthy();
    rerender(<RoutinesView {...props} data={{ ...DATA, routines: [] }} />);
    expect(screen.getByText(/Brak rutyn/)).toBeTruthy();
    rerender(<RoutinesView {...props} data={{ ...DATA, registryError: true }} />);
    expect(screen.getByTestId("routines-registry-warning")).toBeTruthy();
  });

  it("Odśwież woła onRefresh, a leaving dodaje klasę wyjścia", async () => {
    const onRefresh = vi.fn();
    render(<RoutinesView {...props} onRefresh={onRefresh} data={DATA} leaving />);
    expect(screen.getByTestId("routines-view").className).toContain("is-leaving");
    await userEvent.click(screen.getByRole("button", { name: "Odśwież" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
