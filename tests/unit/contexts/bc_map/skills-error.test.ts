// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { boundaryRegistry, REGISTRY_PATH } from "../../helpers/boundaryRegistry";
import { setupTempVault } from "../../helpers/tempVault";

vi.mock("@/contexts/bc_arsenal/services", () => ({
  listArsenal: vi.fn(() => {
    throw new Error("zepsuty Arsenał");
  }),
}));

import { getGraph } from "@/contexts/bc_map/services";

describe("getGraph: błąd odczytu skilli", () => {
  const vault = setupTempVault();

  it("graf działa dalej, skills puste, ostrzeżenie", async () => {
    vault.write(REGISTRY_PATH, boundaryRegistry("/tmp/alfa", "/tmp/beta"));
    const g = await getGraph();
    expect(g.skills).toEqual([]);
    expect(g.clusters.length).toBeGreaterThan(0);
    expect(g.warnings).toContain("Mapa: nie udało się odczytać skilli (pierścień Skille pusty)");
  });
});
