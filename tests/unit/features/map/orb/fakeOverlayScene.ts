import { act } from "@testing-library/react";
import * as THREE from "three";

/**
 * Scena bez WebGL dla nakładek DOM (mózg, pierścień skilli): tryb, `mix` i projekcja ustawiane w teście, klatki
 * wołane ręcznie przez `frame`. Środek mapy na ekranie: (100, 80).
 */
export function fakeOverlayScene(mode: "2d" | "3d", mix: number) {
  const listeners = new Set<() => void>();
  return {
    currentMode: mode,
    mix,
    project: (_p: THREE.Vector3, out: THREE.Vector3) => out.set(100, 80, 0),
    brainLeafRadiusPx: () => 40,
    skillRingRadiusPx: () => 50,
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
