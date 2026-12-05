import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SkillsUsageDto } from "@/contexts/bc_map/schemas";
import { SkillsUsageView } from "@/src/features/map/orb/SkillsUsageView";

afterEach(() => cleanup());

const item = (name: string, slug: string | null, uses: number, tokens: number) => ({
  name,
  slug,
  uses,
  tokens,
  tokensPerRun: uses === 0 ? 0 : Math.round(tokens / uses),
  tokensPerWeek: Math.round(tokens / 4),
});

const DATA: SkillsUsageDto = {
  days: 30,
  totalTokens: 2_400_000,
  totalUses: 17,
  warnings: 0,
  items: [
    item("plan", "plan", 10, 100),
    item("duży", "duzy", 2, 2_000_000),
    item("obcy", null, 5, 50),
    item("zero", "zero", 0, 0),
  ],
};

function setup(over: Partial<React.ComponentProps<typeof SkillsUsageView>> = {}) {
  const props = {
    data: DATA,
    error: false,
    days: 30 as const,
    onDays: vi.fn(),
    onRefresh: vi.fn(),
    onOpenSkill: vi.fn(),
    ...over,
  };
  render(<SkillsUsageView {...props} />);
  return props;
}

const rows = () => within(screen.getByRole("list")).getAllByRole("listitem");

describe("SkillsUsageView", () => {
  it("pokazuje pasek podsumowania: dni, tokeny (szacunek) i liczbę użyć", () => {
    setup();
    const bar = screen.getByTestId("skills-summary");
    expect(bar).toHaveTextContent("30");
    expect(bar).toHaveTextContent("2,4M");
    expect(bar).toHaveTextContent("17");
  });

  it("domyślnie pokazuje tylko użyte, a „Wszystkie” dokłada skille bez użyć", async () => {
    setup();
    expect(rows()).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: /Wszystkie 4/ }));
    expect(rows()).toHaveLength(4);
  });

  it("każde koło ma gradient i połysk (ożywienie), a gradient jest zdefiniowany raz", () => {
    setup();
    expect(document.querySelectorAll(".orb-skillsview__shine")).toHaveLength(3);
    expect(document.querySelectorAll("radialGradient")).toHaveLength(1);
    expect(document.querySelector("circle")?.getAttribute("fill")).toMatch(/^url\(#/);
  });

  it("koła wyrastają ze środka: każde ma przesunięcie startowe --dx/--dy", () => {
    setup();
    const enter = document.querySelector(".orb-skillsview__enter") as HTMLElement;
    expect(enter.style.getPropertyValue("--dx")).toMatch(/^-?\d/);
    expect(enter.style.getPropertyValue("--dy")).toMatch(/^-?\d/);
  });

  it("przy wyjściu (leaving) widok dostaje klasę is-leaving", () => {
    setup({ leaving: true });
    expect(screen.getByTestId("skills-view")).toHaveClass("is-leaving");
  });

  it("lewy przełącznik zmienia kolejność listy", async () => {
    setup();
    expect(rows()[0]).toHaveTextContent("plan");
    await userEvent.click(screen.getByRole("button", { name: "Tokeny tygodniowo" }));
    expect(rows()[0]).toHaveTextContent("duży");
  });

  it("wiersz pokazuje liczbę użyć nad paskiem i „użycia · tokeny” pod paskiem", () => {
    setup();
    const first = rows()[0];
    expect(within(first).getByTestId("row-uses")).toHaveTextContent("10 użyć");
    expect(within(first).getByTestId("row-meta")).toHaveTextContent("10 użyć · 100 tok");
  });

  it("klik wiersza ze slugiem woła onOpenSkill, wiersz spoza Arsenału nie jest przyciskiem", async () => {
    const p = setup();
    await userEvent.click(within(rows()[0]).getByRole("button"));
    expect(p.onOpenSkill).toHaveBeenCalledWith("plan", "plan");
    const foreign = rows().find((r) => r.textContent?.includes("obcy"))!;
    expect(within(foreign).queryByRole("button")).toBeNull();
  });

  it("przełącznik 7 dni woła onDays(7)", async () => {
    const p = setup();
    await userEvent.click(screen.getByRole("button", { name: "7 dni" }));
    expect(p.onDays).toHaveBeenCalledWith(7);
  });

  it("odświeżanie woła onRefresh", async () => {
    const p = setup();
    await userEvent.click(screen.getByRole("button", { name: "Odśwież" }));
    expect(p.onRefresh).toHaveBeenCalled();
  });

  it("błąd pokazuje komunikat zamiast listy", () => {
    setup({ data: null, error: true });
    expect(screen.getByText("Nie udało się wczytać statystyk skilli.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("„Używane” bez żadnego użycia pokazuje osobny komunikat", () => {
    setup({ data: { ...DATA, totalUses: 0, totalTokens: 0, items: [item("zero", "zero", 0, 0)] } });
    expect(screen.getByText("Brak użyć skilli w tym oknie.")).toBeInTheDocument();
  });

  it("dane z innego okna niż wybrane (spóźniona odpowiedź) pokazują wczytywanie, nie stare liczby", () => {
    setup({ data: { ...DATA, days: 7 }, days: 30 });
    expect(screen.getByText("Wczytywanie logów…")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
