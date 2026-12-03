import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import "@/src/i18n";

import { RemindersBar } from "@/src/features/home/RemindersBar";

const AUDIT = {
  id: "audyt-workspace",
  name: "Audyt workspace",
  hint: "/audyt-workspace",
  next: "2027-01-03",
  daysOverdue: 3,
};
const FOCUS = { id: "focus", name: "Focus tygodnia", next: "2027-01-06", daysOverdue: 0 };

const ok = (body: unknown) => ({ ok: true, json: async () => body });
const list = (reminders: unknown[]) => ok({ reminders });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("RemindersBar", () => {
  test("renders nothing when nothing is due", async () => {
    const apiFetch = vi.fn().mockResolvedValue(list([]));
    const { container } = render(<RemindersBar apiFetch={apiFetch} />);
    await act(async () => {});
    expect(apiFetch).toHaveBeenCalledWith("/api/reminders");
    expect(container).toBeEmptyDOMElement();
  });

  test("renders nothing when request fails", async () => {
    const apiFetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    const { container } = render(<RemindersBar apiFetch={apiFetch} />);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });

  test("shows each due reminder in API order with hint and overdue text", async () => {
    render(<RemindersBar apiFetch={vi.fn().mockResolvedValue(list([AUDIT, FOCUS]))} />);
    const bars = await screen.findAllByRole("status");
    expect(bars).toHaveLength(2);
    expect(bars[0].textContent).toContain("Audyt workspace");
    expect(bars[0].textContent).toContain("termin minął 3 dni temu");
    expect(bars[0].querySelector("code")?.textContent).toBe("/audyt-workspace");
    expect(bars[1].textContent).toContain("Focus tygodnia");
    expect(bars[1].textContent).toContain("termin dziś");
  });

  test("Done posts, disables button while saving and hides the bar", async () => {
    let resolvePost: (v: unknown) => void = () => {};
    const apiFetch = vi
      .fn()
      .mockResolvedValueOnce(list([AUDIT]))
      .mockImplementationOnce(() => new Promise((r) => (resolvePost = r)));
    render(<RemindersBar apiFetch={apiFetch} />);
    const button = await screen.findByRole("button", { name: "Zrobione" });
    fireEvent.click(button);
    expect(apiFetch).toHaveBeenLastCalledWith("/api/reminders/audyt-workspace/done", {
      method: "POST",
    });
    expect(button).toBeDisabled();
    await act(async () => resolvePost(ok({ ...AUDIT, next: "2027-02-06", daysOverdue: 0 })));
    expect(screen.queryByText("Audyt workspace")).toBeNull();
  });

  test("failed Done keeps the bar and shows error", async () => {
    const apiFetch = vi
      .fn()
      .mockResolvedValueOnce(list([AUDIT]))
      .mockResolvedValueOnce({ ok: false, status: 500 });
    render(<RemindersBar apiFetch={apiFetch} />);
    fireEvent.click(await screen.findByRole("button", { name: "Zrobione" }));
    expect(await screen.findByText("Nie udało się zapisać")).toBeTruthy();
    expect(screen.getByText("Audyt workspace")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Zrobione" })).not.toBeDisabled();
  });
});
