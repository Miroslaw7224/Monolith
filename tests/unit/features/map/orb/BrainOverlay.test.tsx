import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MapBrainDto } from "@/contexts/bc_map/schemas";
import { BrainOverlay } from "@/src/features/map/orb/BrainOverlay";
import { fakeOverlayScene as fakeScene, frame } from "./fakeOverlayScene";

afterEach(() => cleanup());

const brain: MapBrainDto = {
  path: "NEXUS/CLAUDE.global.md",
  links: [{ kind: "leaf", label: "AGENTS.md" }],
};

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

  it("liście (kropki i podpisy) tylko w zaznaczeniu: bez kolizji z pierścieniem skilli", () => {
    const scene = fakeScene("2d", 1);
    const { container, rerender } = render(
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
    expect(container.querySelector(".orb-brain__leaf")).toBeNull();
    rerender(
      <BrainOverlay scene={scene} brain={brain} selected onToggle={vi.fn()} onHover={vi.fn()} />
    );
    expect(screen.getByText("AGENTS.md")).toBeInTheDocument();
    expect(container.querySelector(".orb-brain__leaf")).not.toBeNull();
  });
});
