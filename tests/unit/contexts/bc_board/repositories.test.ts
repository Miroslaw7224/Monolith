// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  createBoard,
  deleteBoard,
  getBoard,
  listBoards,
  renameBoard,
  saveBoard,
} from "@/contexts/bc_board/repositories";
import { setupTempVault } from "../../helpers/tempVault";

const vault = setupTempVault();
const CONTENT = { tiles: [{ id: "t1" }], frames: [], edges: [] };

function file(id: string, extra: Record<string, unknown>) {
  vault.write(`Board/${id}.json`, JSON.stringify({ ...CONTENT, ...extra }));
}

describe("board repository", () => {
  it("lists boards newest first, skipping corrupt files and files without a title", async () => {
    file("a", {
      title: "A",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    file("b", {
      title: "B",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-02-01T00:00:00.000Z",
    });
    file("old", { updatedAt: "2026-03-01T00:00:00.000Z" });
    vault.write("Board/broken.json", "{");
    vault.write("Board/notes.txt", "x");
    expect(await listBoards()).toEqual([
      { id: "b", title: "B", updatedAt: "2026-02-01T00:00:00.000Z" },
      { id: "a", title: "A", updatedAt: "2026-01-01T00:00:00.000Z" },
    ]);
  });

  it("returns an empty list when Board/ does not exist", async () => {
    expect(await listBoards()).toEqual([]);
  });

  it("createBoard writes an empty board with the title", async () => {
    const created = await createBoard("Plan");
    expect(created.id).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    const stored = JSON.parse(vault.read(`Board/${created.id}.json`)!);
    expect(stored).toMatchObject({ title: "Plan", tiles: [], frames: [], edges: [] });
    expect(stored.createdAt).toBe(stored.updatedAt);
    expect(await getBoard(created.id)).toEqual({ id: created.id, ...stored });
  });

  it("saveBoard keeps title and createdAt and bumps updatedAt", async () => {
    file("a", {
      title: "A",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    const saved = await saveBoard("a", { tiles: [], frames: [], edges: [] });
    const stored = JSON.parse(vault.read("Board/a.json")!);
    expect(stored).toMatchObject({ title: "A", createdAt: "2026-01-01T00:00:00.000Z", tiles: [] });
    expect(stored.updatedAt).not.toBe("2026-01-01T00:00:00.000Z");
    expect(saved).toEqual({ id: "a", ...stored });
  });

  it("renameBoard changes only the title", async () => {
    file("a", {
      title: "A",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    await renameBoard("a", "Nowa");
    expect(JSON.parse(vault.read("Board/a.json")!)).toMatchObject({ title: "Nowa", ...CONTENT });
  });

  it("deleteBoard removes the file", async () => {
    file("a", { title: "A", createdAt: "x", updatedAt: "x" });
    await deleteBoard("a");
    expect(vault.read("Board/a.json")).toBeNull();
  });

  it("unknown and unsafe ids are not found", async () => {
    expect(await getBoard("nope")).toBeNull();
    expect(await getBoard("../x")).toBeNull();
    for (const id of ["nope", "../x"]) {
      await expect(saveBoard(id, { tiles: [], frames: [], edges: [] })).rejects.toMatchObject({
        statusCode: 404,
      });
      await expect(renameBoard(id, "X")).rejects.toMatchObject({ statusCode: 404 });
      await expect(deleteBoard(id)).rejects.toMatchObject({ statusCode: 404 });
    }
  });

  it("reading a corrupt file names the file", async () => {
    vault.write("Board/a.json", "{");
    await expect(getBoard("a")).rejects.toThrow(/Board\/a\.json/);
    file("b", { updatedAt: "x" });
    await expect(getBoard("b")).rejects.toThrow(/Board\/b\.json/);
  });
});
