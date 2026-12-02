import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import "@/src/i18n";
import type { AppDTO } from "@/contexts/bc_apps/schemas";
import { AppTabsBar } from "@/src/features/app-tabs/AppTabsBar";
import { MONOLITH_TAB } from "@/src/features/app-tabs/tabsState";

const app = (id: string, name: string): AppDTO => ({
  id,
  name,
  url: "http://127.0.0.1:3000",
  icon: "🎨",
  running: true,
  startedByMonolith: false,
  starting: false,
  canStart: false,
});

const A = app("a", "Alfa");
const B = app("b", "Beta");

const setup = (open: AppDTO[], active: string) => {
  const handlers = {
    onActivate: vi.fn(),
    onClose: vi.fn(),
    onShowMonolith: vi.fn(),
  };
  const view = render(<AppTabsBar open={open} active={active} {...handlers} />);
  return { ...view, ...handlers };
};

afterEach(cleanup);

describe("AppTabsBar", () => {
  test("renders nothing when no app is open", () => {
    const { container } = setup([], MONOLITH_TAB);
    expect(container).toBeEmptyDOMElement();
  });

  test("renders Monolith tab and one tab per app", () => {
    setup([A, B], MONOLITH_TAB);
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getByRole("tab", { name: /Monolith/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Alfa/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Beta/ })).toBeTruthy();
  });

  test("active tab has aria-selected true, others false", () => {
    setup([A, B], "b");
    expect(screen.getByRole("tab", { name: /Beta/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: /Alfa/ }).getAttribute("aria-selected")).toBe("false");
    expect(screen.getByRole("tab", { name: /Monolith/ }).getAttribute("aria-selected")).toBe(
      "false"
    );
  });

  test("click on an app tab calls onActivate with its id", () => {
    const { onActivate } = setup([A, B], MONOLITH_TAB);
    fireEvent.click(screen.getByRole("tab", { name: /Beta/ }));
    expect(onActivate).toHaveBeenCalledWith("b");
  });

  test("click on Monolith tab calls onShowMonolith", () => {
    const { onShowMonolith } = setup([A], "a");
    fireEvent.click(screen.getByRole("tab", { name: /Monolith/ }));
    expect(onShowMonolith).toHaveBeenCalledTimes(1);
  });

  test("close button calls onClose with id and does not activate the tab", () => {
    const { onClose, onActivate } = setup([A, B], MONOLITH_TAB);
    fireEvent.click(screen.getByRole("button", { name: "Zamknij: Alfa" }));
    expect(onClose).toHaveBeenCalledWith("a");
    expect(onActivate).not.toHaveBeenCalled();
  });
});
