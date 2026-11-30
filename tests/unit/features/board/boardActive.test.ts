import { afterEach, describe, expect, it, vi } from "vitest";
import { readActiveBoardId, storeActiveBoardId } from "@/src/features/board/boardActive";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("boardActive", () => {
  it("round-trips the id under board-active-id", () => {
    expect(readActiveBoardId()).toBeNull();
    storeActiveBoardId("b1");
    expect(localStorage.getItem("board-active-id")).toBe("b1");
    expect(readActiveBoardId()).toBe("b1");
  });
  it("survives a blocked localStorage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(readActiveBoardId()).toBeNull();
  });
});
