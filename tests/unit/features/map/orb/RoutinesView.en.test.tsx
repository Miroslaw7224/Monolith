import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RoutinesDto } from "@/contexts/bc_map/schemas";
import { RoutinesView } from "@/src/features/map/orb/RoutinesView";
import { setLanguage } from "@/src/i18n";

afterEach(async () => {
  cleanup();
  await act(async () => {
    await setLanguage("pl");
  });
});

const DATA: RoutinesDto = {
  routines: [
    {
      id: "reminder:audyt",
      name: "Audit",
      kind: "reminder",
      source: "reminder",
      status: "active",
      schedule: { type: "every", n: 1, unit: "m", next: "2027-01-03" },
      days: ["mon"],
      tokens: { state: "count", perWeek: 854_800 },
      note: null,
      skill: "audit",
    },
  ],
  skipped: 0,
  registryError: false,
  totalTokensPerWeek: 854_800,
};

describe("RoutinesView po angielsku", () => {
  it("wszystkie napisy tokenów, harmonogramu i dni są po angielsku", async () => {
    await act(async () => {
      await setLanguage("en");
    });
    render(<RoutinesView data={DATA} error={false} leaving={false} onRefresh={vi.fn()} />);
    expect(screen.getByTestId("routines-summary").textContent).toBe("Total 854,8k tok/wk");
    expect(screen.getByTestId("routine-tokens").textContent).toBe("854,8k tok/wk");
    expect(screen.getByText(/every 1 mo/)).toBeTruthy();
    const on = screen.getByTestId("routine-days-reminder:audyt").querySelectorAll(".is-on");
    expect([...on].map((d) => d.textContent)).toEqual(["Mon"]);
  });
});
