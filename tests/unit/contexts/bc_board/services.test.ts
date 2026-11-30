// @vitest-environment node
import { describe, it, expect } from "vitest";
import * as services from "@/contexts/bc_board/services";
import { setupTempVault } from "../../helpers/tempVault";

setupTempVault();
const board = {
  tiles: [{ id: "t1", title: "A", note: "", x: 0, y: 0, w: 240, h: 120, frame: null }],
  frames: [],
  edges: [],
};

describe("bc_board services", () => {
  it("creates, saves, renames, lists and deletes a board", async () => {
    const created = await services.createBoard("Plan");
    await services.saveBoard(created.id, board);
    await services.renameBoard(created.id, "Plan 2");
    expect(await services.getBoard(created.id)).toMatchObject({ title: "Plan 2", ...board });
    expect((await services.listBoards()).map((b) => b.title)).toEqual(["Plan 2"]);
    await services.deleteBoard(created.id);
    expect(await services.listBoards()).toEqual([]);
  });

  it("returns null for an unknown board", async () => {
    expect(await services.getBoard("nope")).toBeNull();
  });
});
