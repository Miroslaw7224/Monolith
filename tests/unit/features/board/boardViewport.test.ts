import { afterEach, describe, expect, it, vi } from "vitest";
import { readViewport, storeViewport } from "@/src/features/board/boardViewport";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("boardViewport", () => {
  it("returns null when nothing is stored", () => {
    expect(readViewport("a")).toBeNull();
  });

  it("round-trips the viewport under a per-board key", () => {
    storeViewport("a", { x: 10, y: 20, zoom: 0.8 });
    expect(readViewport("a")).toEqual({ x: 10, y: 20, zoom: 0.8 });
    expect(localStorage.getItem("board-viewport:a")).not.toBeNull();
  });

  it("keeps viewports apart per board", () => {
    storeViewport("a", { x: 1, y: 1, zoom: 1 });
    expect(readViewport("b")).toBeNull();
  });

  it("board 'board' falls back to the legacy key, other ids do not", () => {
    localStorage.setItem("board-viewport", JSON.stringify({ x: 5, y: 6, zoom: 0.5 }));
    expect(readViewport("board")).toEqual({ x: 5, y: 6, zoom: 0.5 });
    expect(readViewport("other")).toBeNull();
    storeViewport("board", { x: 9, y: 9, zoom: 1 });
    expect(readViewport("board")).toEqual({ x: 9, y: 9, zoom: 1 });
  });

  it("returns null for corrupted or non-numeric data", () => {
    localStorage.setItem("board-viewport:a", "{nie json");
    expect(readViewport("a")).toBeNull();
    localStorage.setItem("board-viewport:a", JSON.stringify({ x: "a", y: 1, zoom: 1 }));
    expect(readViewport("a")).toBeNull();
  });

  it("returns null instead of throwing when localStorage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(readViewport("a")).toBeNull();
  });

  it("does not throw when localStorage rejects the write", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => storeViewport("a", { x: 1, y: 2, zoom: 1 })).not.toThrow();
  });
});
