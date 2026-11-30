// @vitest-environment node
import { describe, expect, it } from "vitest";
import { migrateBoardMulti } from "@/scripts/migrate-board-multi/run";
import { setupTempVault } from "../helpers/tempVault";

const vault = setupTempVault();
const FILE = "Board/board.json";
const tiles = [{ id: "t1", title: "A", note: "", x: 0, y: 0, w: 240, h: 120, frame: null }];

describe("migrateBoardMulti", () => {
  it("adds title and createdAt and keeps the content", () => {
    vault.write(
      FILE,
      JSON.stringify({ tiles, frames: [], edges: [], updatedAt: "2026-11-01T00:00:00.000Z" })
    );
    expect(migrateBoardMulti(vault.root).exitCode).toBe(0);
    expect(JSON.parse(vault.read(FILE)!)).toEqual({
      title: "Tablica",
      tiles,
      frames: [],
      edges: [],
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    });
  });

  it("uses the current time when updatedAt is missing", () => {
    vault.write(FILE, JSON.stringify({ tiles: [], frames: [], edges: [] }));
    migrateBoardMulti(vault.root);
    expect(JSON.parse(vault.read(FILE)!).createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("a second run changes nothing", () => {
    vault.write(
      FILE,
      JSON.stringify({ tiles, frames: [], edges: [], updatedAt: "2026-11-01T00:00:00.000Z" })
    );
    migrateBoardMulti(vault.root);
    const after = vault.read(FILE);
    const second = migrateBoardMulti(vault.root);
    expect(second).toEqual({ exitCode: 0, message: expect.stringContaining("już zmigrowany") });
    expect(vault.read(FILE)).toBe(after);
  });

  it("missing file: exit 0, nothing written", () => {
    expect(migrateBoardMulti(vault.root)).toEqual({
      exitCode: 0,
      message: expect.stringContaining("nic do zrobienia"),
    });
    expect(vault.read(FILE)).toBeNull();
  });

  it("corrupt JSON: exit 1, file untouched", () => {
    vault.write(FILE, "{");
    const result = migrateBoardMulti(vault.root);
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain("Board/board.json");
    expect(vault.read(FILE)).toBe("{");
  });
});
