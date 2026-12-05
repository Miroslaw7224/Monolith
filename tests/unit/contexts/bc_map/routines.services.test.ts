import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SkillsUsage } from "@/contexts/bc_map/models";
import { setupTempVault } from "../../helpers/tempVault";

const usage: SkillsUsage = {
  days: 7,
  warnings: 0,
  items: [
    { name: "audyt-workspace", slug: "audyt-workspace", uses: 3, tokens: 900_000 },
    { name: "puste", slug: "puste", uses: 0, tokens: 0 },
    { name: "plug:cmd", slug: null, uses: 2, tokens: 50_000 },
  ],
};

vi.mock("@/contexts/bc_map/services/skillUsage", () => ({
  getSkillsUsage: vi.fn(async () => usage),
}));

import { getRoutines } from "@/contexts/bc_map/services/routines";

const vault = setupTempVault();

const REMINDERS = [
  "version: 1",
  "reminders:",
  "  - id: audyt",
  "    name: Audyt workspace",
  "    every: 1m",
  '    next: "2027-01-03"',
  "    hint: /audyt-workspace",
  "  - id: bez-hintu",
  "    name: Coś ręcznie",
  "    every: 2w",
  '    next: "2026-12-20"',
].join("\n");

const reg = (...lines: string[]) =>
  vault.write("Routines/routines.yaml", ["version: 1", "routines:", ...lines].join("\n"));

beforeEach(() => {
  vault.write("Reminders/reminders.yaml", REMINDERS);
});

describe("getRoutines", () => {
  it("scala trzy źródła z prefiksami id", async () => {
    reg("  - { id: nexus-sync, name: Sync, kind: system, status: active, model: false }");
    const r = await getRoutines();
    expect(r.items.map((i) => i.id).sort()).toEqual([
      "builtin:szlify-skilli",
      "registry:nexus-sync",
      "reminder:audyt",
      "reminder:bez-hintu",
    ]);
    expect(r.registryError).toBe(false);
  });

  it("przypomnienie z hint /slug dostaje tokeny skilla; bez hintu jest nieznane", async () => {
    const r = await getRoutines();
    const byId = Object.fromEntries(r.items.map((i) => [i.id, i]));
    expect(byId["reminder:audyt"].tokens).toEqual({ state: "count", perWeek: 900_000 });
    expect(byId["reminder:audyt"].schedule).toEqual({
      type: "every",
      n: 1,
      unit: "m",
      next: "2027-01-03",
    });
    expect(byId["reminder:bez-hintu"].tokens).toEqual({ state: "unknown" });
  });

  it("Szlify skilli jest bez modelu i aktywne", async () => {
    const r = await getRoutines();
    const b = r.items.find((i) => i.id === "builtin:szlify-skilli");
    expect(b?.tokens).toEqual({ state: "none" });
    expect(b?.status).toBe("active");
    expect(b?.schedule).toEqual({ type: "onAppOpen" });
  });

  it("rejestr: model:false wygrywa nad skill; model:true bez skilla jest nieznany; skill wtyczki po nazwie; skill bez użyć to 0", async () => {
    reg(
      "  - { id: a, name: A, kind: skill, status: active, skill: audyt-workspace, model: false }",
      "  - { id: b, name: B, kind: app, status: active, model: true }",
      "  - { id: c, name: C, kind: skill, status: on_demand, skill: 'plug:cmd' }",
      "  - { id: d, name: D, kind: skill, status: paused, skill: puste }",
      "  - { id: e, name: E, kind: hook, status: active }"
    );
    const byId = Object.fromEntries((await getRoutines()).items.map((i) => [i.id, i]));
    expect(byId["registry:a"].tokens).toEqual({ state: "none" });
    expect(byId["registry:b"].tokens).toEqual({ state: "unknown" });
    expect(byId["registry:c"].tokens).toEqual({ state: "count", perWeek: 50_000 });
    expect(byId["registry:d"].tokens).toEqual({ state: "count", perWeek: 0 });
    expect(byId["registry:e"].tokens).toEqual({ state: "unknown" });
  });

  it("suma w nagłówku liczy każdy skill raz", async () => {
    reg(
      "  - { id: a, name: A, kind: skill, status: active, skill: audyt-workspace }",
      "  - { id: b, name: B, kind: skill, status: active, skill: audyt-workspace }"
    );
    // przypomnienie `audyt` też wskazuje ten sam skill: razem trzy wiersze, jedna wartość w sumie
    expect((await getRoutines()).totalTokensPerWeek).toBe(900_000);
  });

  it("zepsuty rejestr: ostrzeżenie, a przypomnienia i Szlify skilli nadal są", async () => {
    vault.write("Routines/routines.yaml", "routines: [\n  - {");
    const r = await getRoutines();
    expect(r.registryError).toBe(true);
    expect(r.items.map((i) => i.id)).toContain("builtin:szlify-skilli");
    expect(r.items.map((i) => i.id)).toContain("reminder:audyt");
  });

  it("domyślnie sortuje po tokenach: liczby malejąco, potem „bez modelu”, na końcu nieznane", async () => {
    reg("  - { id: z, name: Z, kind: skill, status: active, skill: 'plug:cmd' }");
    const states = (await getRoutines()).items.map((i) => i.tokens.state);
    expect(states).toEqual(["count", "count", "none", "unknown"]);
  });

  it("liczy pominięte wpisy rejestru", async () => {
    reg("  - { name: Bez id, kind: hook, status: active }");
    expect((await getRoutines()).skipped).toBe(1);
  });
});
