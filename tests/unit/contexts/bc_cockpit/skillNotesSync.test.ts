import { describe, expect, it, vi } from "vitest";
import * as tasks from "@/contexts/bc_tasks/services";
import { syncSkillNotes } from "@/contexts/bc_cockpit/services";
import { localIsoDate } from "@/lib/schema/archive-date";
import { setupTempVault } from "../../helpers/tempVault";

const vault = setupTempVault();
const NOTES = "Arsenal/Skills/handoff/uwagi.md";
const TITLE = "Szlify skilli";

const open = async () => (await tasks.getTasks()).filter((t) => t.title === TITLE);

describe("syncSkillNotes", () => {
  it("bez nowych uwag nic nie robi: brak zadania i brak zapisu", async () => {
    vault.write(NOTES, "- [x] 2026-12-01 — stara\n");
    expect(await syncSkillNotes()).toEqual({ added: 0, created: false });
    expect(await open()).toEqual([]);
    expect(vault.read(NOTES)).toBe("- [x] 2026-12-01 — stara\n");
  });

  it("brak otwartego zadania: tworzy nowe z terminem na dziś i oznacza uwagi", async () => {
    vault.write(NOTES, "- [ ] 2026-12-05 — krok 2 jest nieaktualny\n");
    expect(await syncSkillNotes()).toEqual({ added: 1, created: true });
    const [task] = await open();
    expect(task.status).toBe("todo");
    expect(task.project ?? null).toBeNull();
    expect(task.due_date).toBe(localIsoDate(new Date()));
    expect(task.description).toBe("- [ ] handoff: krok 2 jest nieaktualny");
    expect(vault.read(NOTES)).toBe("- [x] 2026-12-05 — krok 2 jest nieaktualny\n");
  });

  it("jest otwarte zadanie: dopisuje punkty do jego checklisty", async () => {
    const existing = await tasks.createTask({ title: TITLE, description: "- [ ] stary: punkt" });
    vault.write(NOTES, "- [ ] 2026-12-05 — nowy problem\n");
    expect(await syncSkillNotes()).toEqual({ added: 1, created: false });
    expect(await open()).toHaveLength(1);
    const [task] = await open();
    expect(task.id).toBe(existing.id);
    expect(task.description).toBe("- [ ] stary: punkt\n- [ ] handoff: nowy problem");
  });

  it("zadanie done: powstaje nowe, stare zostaje nietknięte", async () => {
    const done = await tasks.createTask({ title: TITLE, status: "done", description: "stare" });
    vault.write(NOTES, "- [ ] 2026-12-05 — nowy problem\n");
    expect(await syncSkillNotes()).toEqual({ added: 1, created: true });
    const all = await open();
    expect(all).toHaveLength(2);
    expect(all.find((t) => t.id === done.id)?.description).toBe("stare");
  });

  it("drugie wywołanie nic nie dubluje", async () => {
    vault.write(NOTES, "- [ ] 2026-12-05 — jeden\n");
    await syncSkillNotes();
    expect(await syncSkillNotes()).toEqual({ added: 0, created: false });
    expect((await open())[0].description).toBe("- [ ] handoff: jeden");
  });

  it("dwa równoległe wywołania dopisują punkt raz", async () => {
    vault.write(NOTES, "- [ ] 2026-12-05 — jeden\n");
    await Promise.all([syncSkillNotes(), syncSkillNotes()]);
    const all = await open();
    expect(all).toHaveLength(1);
    expect(all[0].description).toBe("- [ ] handoff: jeden");
  });

  it("błąd zapisu zadania: uwaga zostaje nowa i wraca przy następnym wywołaniu", async () => {
    vault.write(NOTES, "- [ ] 2026-12-05 — jeden\n");
    const spy = vi.spyOn(tasks, "createTask").mockRejectedValueOnce(new Error("zapis padł"));
    await expect(syncSkillNotes()).rejects.toThrow("zapis padł");
    spy.mockRestore();
    expect(vault.read(NOTES)).toBe("- [ ] 2026-12-05 — jeden\n");
    expect(await syncSkillNotes()).toEqual({ added: 1, created: true });
  });
});
