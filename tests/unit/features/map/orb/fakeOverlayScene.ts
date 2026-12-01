import { act } from "@testing-library/react";
import * as THREE from "three";
import type { SkillSlots } from "@/src/features/map/orb/layouts/types";

/** Trzy kropki skilli: góra, prawo, dół okręgu 0,5; promień kropki 0,05 (10 px przy 100 px na jednostkę). */
export const SLOTS: SkillSlots = {
  positions: new Float32Array([0, 0.5, 0, 0.5, 0, 0, 0, -0.5, 0]),
  radii: new Float32Array([0.05, 0.05, 0.05]),
  center: [0, 0],
  radius: 0.6,
  bubble: true,
  disk: true,
  label: [0, 0],
};

/**
 * Scena bez WebGL dla nakładek DOM (mózg, pierścień skilli): tryb, `mix` i projekcja ustawiane w teście, klatki
 * wołane ręcznie przez `frame`. Środek mapy na ekranie: (100, 80), 100 px na jednostkę świata.
 */
export function fakeOverlayScene(mode: "2d" | "3d", mix: number, slots: SkillSlots | null = SLOTS) {
  const listeners = new Set<() => void>();
  return {
    currentMode: mode,
    mix,
    project: (p: THREE.Vector3, out: THREE.Vector3) => out.set(100 + p.x * 100, 80 - p.y * 100, 0),
    pxPerUnitAt: () => 100,
    brainLeafRadiusPx: () => 40,
    brainIconPx: () => 64,
    skillSlots: () => slots,
    addFrameListener: (fn: () => void) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    tick: () => listeners.forEach((fn) => fn()),
  };
}

export const frame = (scene: { tick(): void }) => act(() => scene.tick());
