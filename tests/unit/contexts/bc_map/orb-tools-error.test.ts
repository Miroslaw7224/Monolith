// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { boundaryRegistry, REGISTRY_PATH } from "../../helpers/boundaryRegistry";
import { setupTempVault } from "../../helpers/tempVault";

vi.mock("@/contexts/bc_resources/services", () => ({
  getResources: vi.fn(async () => {
    throw new Error("zepsuty YAML");
  }),
}));

import { getGraph } from "@/contexts/bc_map/services";

describe("getGraph: błąd odczytu zasobów", () => {
  const vault = setupTempVault();

  it("graf działa dalej, tools puste, ostrzeżenie", async () => {
    vault.write(REGISTRY_PATH, boundaryRegistry("/tmp/alfa", "/tmp/beta"));
    const g = await getGraph();
    expect(g.tools).toEqual([]);
    expect(g.warnings).toContain(
      "Mapa: nie udało się odczytać zasobów (pierścień Narzędzia pusty)"
    );
  });
});
