import { describe, expect, it } from "vitest";
import { BRAIN_CORE } from "@/src/features/map/orb/layouts/core";
import type { Layout, LayoutResult } from "@/src/features/map/orb/layouts/types";
import { makeMockGraph } from "@/src/features/map/orb/mockGraph";
import { toOrbGraph } from "@/src/features/map/orb/model";

const brain = { path: "NEXUS/CLAUDE.global.md" as const, links: [] };
const EPS = 1e-5;

/** Nic (notatka ani niepusty bąbel) bliżej (0,0) niż `BRAIN_CORE`; całość w kole 1. */
function expectCore(r: LayoutResult): void {
  const n = r.nodeRadii?.length ?? 0;
  for (let i = 0; i < n; i += 1) {
    const d = Math.hypot(r.positions[i * 3], r.positions[i * 3 + 1]);
    const nr = r.nodeRadii?.[i] ?? 0;
    expect(d - nr).toBeGreaterThanOrEqual(BRAIN_CORE - EPS);
    expect(d + nr).toBeLessThanOrEqual(1 + EPS);
  }
  for (let c = 0; c < r.radii.length; c += 1) {
    if (r.radii[c] === 0) continue;
    const d = Math.hypot(r.centers[c * 3], r.centers[c * 3 + 1]);
    expect(d - r.radii[c]).toBeGreaterThanOrEqual(BRAIN_CORE - EPS);
  }
}

/** B12: wspólne przypadki pustego rdzenia dla układów 2D. */
export function describeCore(name: string, layout: Layout): void {
  describe(`${name}: pusty rdzeń przy mózgu`, () => {
    it("nic bliżej środka niż BRAIN_CORE", () => {
      expectCore(layout(toOrbGraph({ ...makeMockGraph(300, 7), brain })));
    });

    it("graf bez notatek: bez wyjątku", () => {
      const empty = { ...makeMockGraph(300, 7), nodes: [], edges: [], brain };
      expectCore(layout(toOrbGraph(empty)));
    });

    it("bez mózgu, ze skillami: rdzeń jest", () => {
      expectCore(layout(toOrbGraph({ ...makeMockGraph(300, 7), brain: null })));
    });

    it("bez mózgu i bez skilli: wynik jak bez pól brain i skills", () => {
      const dto = { ...makeMockGraph(300, 7), skills: [] };
      expect(layout(toOrbGraph({ ...dto, brain: null }))).toEqual(
        layout(toOrbGraph({ ...dto, skills: undefined }))
      );
    });

    it("BRAIN_CORE = 0,40", () => {
      expect(BRAIN_CORE).toBe(0.4);
    });
  });
}
