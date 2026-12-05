import { describe, expect, it } from "vitest";
import { loadRoutineRegistry } from "@/contexts/bc_map/repositories";
import { setupTempVault } from "../../helpers/tempVault";

const vault = setupTempVault();
const FILE = "Routines/routines.yaml";

describe("loadRoutineRegistry", () => {
  it("czyta poprawny wpis z opcjonalnymi polami", () => {
    vault.write(
      FILE,
      [
        "version: 1",
        "routines:",
        "  - id: nexus-sync",
        "    name: Synchronizacja NEXUS",
        "    kind: system",
        "    schedule: co 5 minut",
        "    days: [mon, fri]",
        "    status: active",
        "    skill: audyt-workspace",
        "    model: false",
        "    note: timer systemd",
      ].join("\n")
    );
    expect(loadRoutineRegistry()).toEqual({
      entries: [
        {
          id: "nexus-sync",
          name: "Synchronizacja NEXUS",
          kind: "system",
          schedule: "co 5 minut",
          days: ["mon", "fri"],
          status: "active",
          skill: "audyt-workspace",
          model: false,
          note: "timer systemd",
        },
      ],
      skipped: 0,
      error: false,
    });
  });

  it("wpis bez id, ze złym statusem albo rodzajem jest pomijany i liczony", () => {
    vault.write(
      FILE,
      [
        "version: 1",
        "routines:",
        "  - name: Bez id",
        "    kind: hook",
        "    status: active",
        "  - id: zly-status",
        "    name: X",
        "    kind: hook",
        "    status: kiedys",
        "  - id: zly-rodzaj",
        "    name: Y",
        "    kind: magia",
        "    status: active",
        "  - id: ok",
        "    name: Dobry",
        "    kind: hook",
        "    status: paused",
      ].join("\n")
    );
    const r = loadRoutineRegistry();
    expect(r.entries.map((e) => e.id)).toEqual(["ok"]);
    expect(r.skipped).toBe(3);
  });

  it("days: odfiltrowuje złe wartości, a gdy żadna nie jest poprawna, daje null", () => {
    vault.write(
      FILE,
      [
        "version: 1",
        "routines:",
        "  - { id: a, name: A, kind: app, status: active, days: [mon, xyz] }",
        "  - { id: b, name: B, kind: app, status: active, days: [xyz] }",
        "  - { id: c, name: C, kind: app, status: active }",
      ].join("\n")
    );
    expect(loadRoutineRegistry().entries.map((e) => e.days)).toEqual([["mon"], null, null]);
  });

  it("brak pliku to pusta lista bez błędu", () => {
    expect(loadRoutineRegistry()).toEqual({ entries: [], skipped: 0, error: false });
  });

  it("zepsuty YAML daje error: true i pustą listę", () => {
    vault.write(FILE, "routines: [\n  - {");
    expect(loadRoutineRegistry()).toEqual({ entries: [], skipped: 0, error: true });
  });
});
