import { act, renderHook } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import type { AppDTO } from "@/contexts/bc_apps/schemas";
import { useAppTabs } from "@/src/features/app-tabs/useAppTabs";
import { MONOLITH_TAB } from "@/src/features/app-tabs/tabsState";

const APP: AppDTO = {
  id: "a",
  name: "Alfa",
  url: "http://127.0.0.1:3000",
  icon: "A",
  running: true,
  startedByMonolith: false,
  starting: false,
  canStart: false,
};

describe("useAppTabs: powrót do Monolith przy zmianie nawigacji", () => {
  test("zmiana klucza nawigacji (np. widok z paska mobilnego) wraca z zakładki aplikacji do Monolith", () => {
    const { result, rerender } = renderHook(({ navKey }) => useAppTabs(navKey), {
      initialProps: { navKey: "home|tasks" },
    });
    act(() => result.current.openApp(APP));
    expect(result.current.tabs.active).toBe("a");
    rerender({ navKey: "planowanie|tasks" });
    expect(result.current.tabs.active).toBe(MONOLITH_TAB);
    expect(result.current.tabs.open).toHaveLength(1);
  });

  test("ten sam klucz nawigacji nie rusza aktywnej zakładki aplikacji", () => {
    const { result, rerender } = renderHook(({ navKey }) => useAppTabs(navKey), {
      initialProps: { navKey: "home|tasks" },
    });
    act(() => result.current.openApp(APP));
    rerender({ navKey: "home|tasks" });
    expect(result.current.tabs.active).toBe("a");
  });
});
