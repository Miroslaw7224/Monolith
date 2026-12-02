// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { AppDTO } from "@/contexts/bc_apps/schemas";
import {
  initialTabs,
  MONOLITH_TAB,
  tabsReducer,
  type TabsState,
} from "@/src/features/app-tabs/tabsState";

const app = (id: string, running = true): AppDTO => ({
  id,
  name: id.toUpperCase(),
  url: `http://127.0.0.1:3000/${id}`,
  icon: "x",
  running,
  startedByMonolith: false,
  starting: false,
  canStart: false,
});

const state = (ids: string[], active: string): TabsState => ({
  open: ids.map((i) => app(i)),
  active,
});
const ids = (s: TabsState) => s.open.map((a) => a.id);

describe("tabsReducer", () => {
  it("starts with no tabs and Monolith active", () => {
    expect(initialTabs).toEqual({ open: [], active: MONOLITH_TAB });
  });

  it("open adds a new app at the end and activates it", () => {
    const next = tabsReducer(state(["a"], "a"), { type: "open", app: app("b") });
    expect(ids(next)).toEqual(["a", "b"]);
    expect(next.active).toBe("b");
  });

  it("open of an existing id does not duplicate, activates and replaces the snapshot", () => {
    const start: TabsState = { open: [app("a", false), app("b")], active: "b" };
    const next = tabsReducer(start, { type: "open", app: app("a", true) });
    expect(ids(next)).toEqual(["a", "b"]);
    expect(next.open[0].running).toBe(true);
    expect(next.active).toBe("a");
  });

  it("close of an inactive tab keeps the active one", () => {
    const next = tabsReducer(state(["a", "b", "c"], "b"), { type: "close", id: "c" });
    expect(ids(next)).toEqual(["a", "b"]);
    expect(next.active).toBe("b");
  });

  it("close of the active tab in the middle activates the previous one", () => {
    const next = tabsReducer(state(["a", "b", "c"], "b"), { type: "close", id: "b" });
    expect(ids(next)).toEqual(["a", "c"]);
    expect(next.active).toBe("a");
  });

  it("close of the active first tab falls back to Monolith", () => {
    const next = tabsReducer(state(["a", "b"], "a"), { type: "close", id: "a" });
    expect(ids(next)).toEqual(["b"]);
    expect(next.active).toBe(MONOLITH_TAB);
  });

  it("close of the last tab leaves none and Monolith active", () => {
    const next = tabsReducer(state(["a"], "a"), { type: "close", id: "a" });
    expect(next).toEqual({ open: [], active: MONOLITH_TAB });
  });

  it("close of an unknown id returns the same state", () => {
    const start = state(["a"], "a");
    expect(tabsReducer(start, { type: "close", id: "zzz" })).toBe(start);
  });

  it("activate of an unknown id returns the same state", () => {
    const start = state(["a"], MONOLITH_TAB);
    expect(tabsReducer(start, { type: "activate", id: "zzz" })).toBe(start);
  });

  it("activate of a known id sets it active", () => {
    const next = tabsReducer(state(["a", "b"], MONOLITH_TAB), { type: "activate", id: "b" });
    expect(next.active).toBe("b");
  });

  it("showMonolith activates Monolith and keeps the open tabs", () => {
    const next = tabsReducer(state(["a", "b"], "b"), { type: "showMonolith" });
    expect(next.active).toBe(MONOLITH_TAB);
    expect(ids(next)).toEqual(["a", "b"]);
  });
});

describe("tabsReducer: refresh", () => {
  it("replaces the snapshot of an open app without changing the active tab or order", () => {
    const start: TabsState = { open: [app("a", false), app("b")], active: "b" };
    const next = tabsReducer(start, {
      type: "refresh",
      app: { ...app("a", true), startedByMonolith: true },
    });
    expect(ids(next)).toEqual(["a", "b"]);
    expect(next.open[0]).toMatchObject({ running: true, startedByMonolith: true });
    expect(next.active).toBe("b");
  });

  it("refresh of an unknown id returns the same state", () => {
    const start = state(["a"], "a");
    expect(tabsReducer(start, { type: "refresh", app: app("zzz") })).toBe(start);
  });
});
