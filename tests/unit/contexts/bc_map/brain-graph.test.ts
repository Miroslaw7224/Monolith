// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundError } from "@/lib/errors";
import { boundaryRegistry, REGISTRY_PATH } from "../../helpers/boundaryRegistry";
import { setupTempVault } from "../../helpers/tempVault";

const mockBrain = vi.hoisted(() => vi.fn());

vi.mock("@/contexts/bc_projects/services", async (orig) => ({
  ...(await orig<typeof import("@/contexts/bc_projects/services")>()),
  readBrainFile: mockBrain,
}));

import { getBrainBody, getGraph } from "@/contexts/bc_map/services";

const MISSING = "Mapa: brak NEXUS/CLAUDE.global.md (węzeł mózgu ukryty)";
const UNSAFE = "Mapa: NEXUS/CLAUDE.global.md pominięty (niebezpieczny plik)";

/** Graf bez pola mózgu i ostrzeżeń: do porównania „reszta grafu bez zmian”. */
const rest = (g: Awaited<ReturnType<typeof getGraph>>) => ({
  ...g,
  brain: undefined,
  warnings: [],
});

describe("getGraph: mózg", () => {
  const vault = setupTempVault();

  beforeEach(() => {
    mockBrain.mockReset();
    vault.write(REGISTRY_PATH, boundaryRegistry("/tmp/alfa", "/tmp/beta"));
  });

  it("plik mózgu: linki w grafie, stała ścieżka", async () => {
    mockBrain.mockReturnValue({ ok: true, text: "`alfa`" });
    const g = await getGraph();
    expect(g.brain).toEqual({
      path: "NEXUS/CLAUDE.global.md",
      links: [{ kind: "project", id: "alfa" }],
    });
    expect(g.warnings).not.toContain(MISSING);
  });

  it("projekt firmowy: sam link, bez dodatkowych pól", async () => {
    mockBrain.mockReturnValue({ ok: true, text: "`beta`" });
    const g = await getGraph();
    expect(g.brain?.links).toEqual([{ kind: "project", id: "beta" }]);
  });

  it.each([
    ["missing", () => ({ ok: false, reason: "missing" }), MISSING],
    ["unsafe", () => ({ ok: false, reason: "unsafe" }), UNSAFE],
    [
      "wyjątek",
      () => {
        throw new Error("zepsuty odczyt");
      },
      UNSAFE,
    ],
  ])("%s: brain null, ostrzeżenie, reszta grafu bez zmian", async (_, impl, warning) => {
    mockBrain.mockReturnValue({ ok: true, text: "" });
    const base = await getGraph();
    mockBrain.mockImplementation(impl);
    const g = await getGraph();
    expect(g.brain).toBeNull();
    expect(g.warnings).toContain(warning);
    expect(rest(g)).toEqual(rest(base));
  });
});

describe("getBrainBody", () => {
  beforeEach(() => {
    mockBrain.mockReset();
  });

  it("treść pliku", () => {
    mockBrain.mockReturnValue({ ok: true, text: "T" });
    expect(getBrainBody()).toEqual({ body: "T" });
  });

  it.each(["missing", "unsafe"])("%s: NotFoundError bez ścieżki dyskowej", (reason) => {
    mockBrain.mockReturnValue({ ok: false, reason });
    let err: unknown;
    try {
      getBrainBody();
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(NotFoundError);
    expect((err as Error).message).not.toMatch(/\/home|\/tmp/);
  });
});
