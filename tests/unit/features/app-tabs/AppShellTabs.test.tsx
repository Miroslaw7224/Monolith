import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import "@/src/i18n";
import type { AppDTO } from "@/contexts/bc_apps/schemas";
import { AppShellTabs } from "@/src/features/app-tabs/AppShellTabs";
import { MONOLITH_TAB, type TabsState } from "@/src/features/app-tabs/tabsState";

const app = (id: string, name: string): AppDTO => ({
  id,
  name,
  url: `http://127.0.0.1:3000/${id}`,
  icon: "x",
  running: true,
  startedByMonolith: false,
  starting: false,
  canStart: false,
});

const handlers = {
  onActivate: vi.fn(),
  onClose: vi.fn(),
  onShowMonolith: vi.fn(),
  onRefresh: vi.fn(),
  apiFetch: vi.fn(),
};
const renderShell = (tabs: TabsState) =>
  render(
    <AppShellTabs tabs={tabs} {...handlers}>
      <p>treść Monolith</p>
    </AppShellTabs>
  );

afterEach(cleanup);

describe("AppShellTabs", () => {
  test("without open apps shows only the children and no tab bar", () => {
    const { container } = renderShell({ open: [], active: MONOLITH_TAB });
    expect(screen.getByText("treść Monolith")).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
  });

  test("Monolith active: children visible, app frames mounted but hidden", () => {
    const { container } = renderShell({
      open: [app("a", "Alfa"), app("b", "Beta")],
      active: MONOLITH_TAB,
    });
    expect(screen.getByText("treść Monolith")).toBeVisible();
    const frames = container.querySelectorAll("iframe");
    expect(frames).toHaveLength(2);
    frames.forEach((f) => expect(f).not.toBeVisible());
  });

  test("app active: its frame visible, children hidden but still mounted", () => {
    const { container } = renderShell({
      open: [app("a", "Alfa"), app("b", "Beta")],
      active: "b",
    });
    expect(screen.getByText("treść Monolith")).not.toBeVisible();
    expect(container.querySelector('iframe[title="Beta"]')).toBeVisible();
    expect(container.querySelector('iframe[title="Alfa"]')).not.toBeVisible();
  });
});
