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

  it("pierwsza kropka na górze okręgu (oś y ekranu w dół)", () => {
    setup();
    expect(dot("Skill: Pisanie planów (Planowanie)").style.transform).toBe("translate(0px, -50px)");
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
