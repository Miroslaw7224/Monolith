import { describe, expect, it } from "vitest";
import * as services from "@/contexts/bc_tasks/services";
import { setupTempVault } from "../../helpers/tempVault";

setupTempVault();

const TITLE = "Szlify skilli";

describe("findOpenTaskByTitle", () => {
  it("zwraca najstarsze otwarte zadanie o tym tytule", async () => {
    const first = await services.createTask({ title: TITLE });
    await new Promise((r) => setTimeout(r, 5));
    await services.createTask({ title: TITLE });
    expect((await services.findOpenTaskByTitle(TITLE))?.id).toBe(first.id);
  });

  it("pomija zadania done, deferred i to_review", async () => {
    await services.createTask({ title: TITLE, status: "done" });
    await services.createTask({ title: TITLE, status: "deferred" });
    await services.createTask({ title: TITLE, status: "to_review" });
    expect(await services.findOpenTaskByTitle(TITLE)).toBeNull();
  });

  it("zwraca null, gdy zadania nie ma", async () => {
    expect(await services.findOpenTaskByTitle(TITLE)).toBeNull();
  });
});

describe("appendChecklistItems", () => {
  it("dopisuje punkty, zachowuje opis i nie dubluje przy drugim wywołaniu", async () => {
    const task = await services.createTask({ title: TITLE, description: "Wstęp" });
    await services.appendChecklistItems(task.id, ["a: jeden", "b: dwa"]);
    await services.appendChecklistItems(task.id, ["b: dwa", "c: trzy"]);
    const after = (await services.getTasks()).find((t) => t.id === task.id);
    expect(after?.description).toBe("Wstęp\n- [ ] a: jeden\n- [ ] b: dwa\n- [ ] c: trzy");
  });

  it("dopisuje do pustego opisu bez wiodącej pustej linii", async () => {
    const task = await services.createTask({ title: TITLE });
    await services.appendChecklistItems(task.id, ["a: jeden"]);
    const after = (await services.getTasks()).find((t) => t.id === task.id);
    expect(after?.description).toBe("- [ ] a: jeden");
  });

  it("rzuca 404, gdy zadania nie ma", async () => {
    await expect(services.appendChecklistItems("brak", ["x"])).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
