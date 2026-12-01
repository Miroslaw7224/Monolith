import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MapSkillGroupDto } from "@/contexts/bc_map/schemas";
import { SkillRing2d } from "@/src/features/map/orb/SkillRing2d";
import { fakeOverlayScene, frame } from "./fakeOverlayScene";

afterEach(() => cleanup());

const skill = (slug: string, name: string) => ({ slug, name, summary: "", projects: [] });
const groups: MapSkillGroupDto[] = [
  {
    id: "a",
    label: "Planowanie",
    skills: [skill("s1", "Pisanie planów"), skill("s2", "Plan B")],
    projects: [],
  },
  { id: "b", label: "Git", skills: [skill("s3", "Commit")], projects: [] },
];

function setup(over: Partial<React.ComponentProps<typeof SkillRing2d>> = {}, mix = 1) {
  const scene = fakeOverlayScene("2d", mix);
  const props = {
    scene,
    groups,
    activeGroup: null,
    dimmed: false,
    onHover: vi.fn(),
    onPreview: vi.fn(),
    ...over,
  };
  const view = render(<SkillRing2d {...props} />);
  frame(scene);
  return { scene, props, view };
}

const dot = (name: string) => screen.getByRole("button", { name });

describe("SkillRing2d", () => {
  it("bez sceny albo bez skilli: nic", () => {
    const { view } = setup({ scene: null });
    expect(view.container).toBeEmptyDOMElement();
    cleanup();
    const again = setup({ groups: [] });
    expect(again.view.container).toBeEmptyDOMElement();
  });

  it("kropki dopiero po końcu morfologii do 2D", () => {
    const { scene } = setup({}, 0.5);
    expect(screen.queryByRole("button", { name: /^Skill:/ })).toBeNull();
    scene.mix = 1;
    frame(scene);
    const all = screen.getAllByRole("button", { name: /^Skill:/ });
    expect(all).toHaveLength(3);
    expect(all[0]).toHaveAccessibleName("Skill: Pisanie planów (Planowanie)");
  });

  it("kropka w miejscu z układu, średnica z promienia i zoomu", () => {
    setup();
    const first = dot("Skill: Pisanie planów (Planowanie)");
    // (0, 0,5) w świecie → 50 px nad środkiem (100, 80); oś y ekranu w dół.
    expect(first.style.transform).toBe("translate(100px, 30px)");
    expect(first.style.getPropertyValue("--d")).toBe("10px");
  });

  it("izolacja innej kategorii: skille przygaszone", () => {
    const { view } = setup({ dimmed: true });
    expect(view.container.firstElementChild).toHaveClass("is-dimmed");
  });

  it("układ bez skilli (null): nic nie widać", () => {
    const scene = fakeOverlayScene("2d", 1, null);
    render(
      <SkillRing2d
        scene={scene}
        groups={groups}
        activeGroup={null}
        dimmed={false}
        onHover={vi.fn()}
        onPreview={vi.fn()}
      />
    );
    frame(scene);
    expect(screen.queryByRole("button", { name: /^Skill:/ })).toBeNull();
  });

  it("klik kropki: podgląd skilla", async () => {
    const { props } = setup();
    await userEvent.setup().click(dot("Skill: Commit (Git)"));
    expect(props.onPreview).toHaveBeenCalledWith("s3", "Commit");
  });

  it("hover: fokus kategorii i podpis", async () => {
    const { props } = setup();
    const user = userEvent.setup();
    await user.hover(dot("Skill: Plan B (Planowanie)"));
    expect(props.onHover).toHaveBeenLastCalledWith("a");
    expect(screen.getByText("Plan B · Planowanie")).toBeInTheDocument();
    await user.unhover(dot("Skill: Plan B (Planowanie)"));
    expect(props.onHover).toHaveBeenLastCalledWith(null);
    expect(screen.queryByText("Plan B · Planowanie")).toBeNull();
  });

  it("zaznaczona kategoria: jej kropki aktywne", () => {
    setup({ activeGroup: "b" });
    expect(dot("Skill: Commit (Git)")).toHaveClass("is-active");
    expect(dot("Skill: Pisanie planów (Planowanie)")).not.toHaveClass("is-active");
  });
});
