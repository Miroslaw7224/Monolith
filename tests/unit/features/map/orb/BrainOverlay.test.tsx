import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MapBrainDto } from "@/contexts/bc_map/schemas";
import { BrainOverlay, type BrainScene } from "@/src/features/map/orb/BrainOverlay";

afterEach(() => cleanup());

const brain: MapBrainDto = {
  path: "NEXUS/CLAUDE.global.md",
  links: [{ kind: "leaf", label: "AGENTS.md" }],
};

/** Scena bez WebGL: tryb, `mix` i projekcja ustawiane w teście, klatki wołane ręcznie. */
function fakeScene(mode: "2d" | "3d", mix: number): BrainScene & { mix: number } {
  return {
    currentMode: mode,
    mix,
    project: (_p: THREE.Vector3, out: THREE.Vector3) => out.set(100, 80, 0),
    brainLeafRadiusPx: () => 40,
    onFrame: null,
  };
}

const frame = (scene: BrainScene) => act(() => scene.onFrame?.());
const icon = () => screen.queryByRole("button", { name: "Mózg: globalny CLAUDE.md" });

describe("BrainOverlay", () => {
  it("bez mózgu: nic", () => {
    const { container } = render(
      <BrainOverlay
        scene={fakeScene("2d", 1)}
        brain={null}
        selected={false}
        onToggle={vi.fn()}
        onHover={vi.fn()}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("ikona ukryta przed końcem morfologii, potem klikalna", async () => {
    const scene = fakeScene("2d", 0.5);
    const onToggle = vi.fn();
    render(
      <BrainOverlay
        scene={scene}
        brain={brain}
        selected={false}
        onToggle={onToggle}
        onHover={vi.fn()}
      />
    );
    frame(scene);
    expect(icon()).toBeNull();
    scene.mix = 1;
    frame(scene);
    await userEvent.setup().click(icon() as HTMLElement);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("w 3D ikony nie ma", () => {
    const scene = fakeScene("3d", 0);
    render(
      <BrainOverlay
        scene={scene}
        brain={brain}
        selected={false}
        onToggle={vi.fn()}
        onHover={vi.fn()}
      />
    );
    frame(scene);
    expect(icon()).toBeNull();
  });

  it("podpisy liści tylko w zaznaczeniu", () => {
    const scene = fakeScene("2d", 1);
    const { rerender } = render(
      <BrainOverlay
        scene={scene}
        brain={brain}
        selected={false}
        onToggle={vi.fn()}
        onHover={vi.fn()}
      />
    );
    frame(scene);
    expect(screen.queryByText("AGENTS.md")).toBeNull();
    rerender(
      <BrainOverlay scene={scene} brain={brain} selected onToggle={vi.fn()} onHover={vi.fn()} />
    );
    expect(screen.getByText("AGENTS.md")).toBeInTheDocument();
  });
});
