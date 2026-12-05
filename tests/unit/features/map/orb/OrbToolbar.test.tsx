import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrbToolbar } from "@/src/features/map/orb/OrbToolbar";

afterEach(() => cleanup());

function setup(over: Partial<React.ComponentProps<typeof OrbToolbar>> = {}) {
  const props = {
    mode: "3d" as const,
    layout2d: "circle" as const,
    motion: true,
    skillsActive: false,
    onMode: vi.fn(),
    onLayout2d: vi.fn(),
    onMotion: vi.fn(),
    onFit: vi.fn(),
    onSkills: vi.fn(),
    ...over,
  };
  render(<OrbToolbar {...props} />);
  return props;
}

const modeGroup = () =>
  screen.getByRole("button", { name: "3D Orb" }).closest('[role="group"]') as HTMLElement;

describe("OrbToolbar: przełącznik widoku", () => {
  it("Skille jest trzecim przyciskiem w grupie z 3D Orb i 2D Map", () => {
    setup();
    const names = within(modeGroup())
      .getAllByRole("button")
      .map((b) => b.textContent);
    expect(names).toEqual(["3D Orb", "2D Map", "Skille"]);
  });

  it("klik Skille woła onSkills", async () => {
    const p = setup();
    await userEvent.click(within(modeGroup()).getByRole("button", { name: "Skille" }));
    expect(p.onSkills).toHaveBeenCalled();
  });

  it("gdy Skille aktywne, 3D Orb nie jest zaznaczone, a Skille tak", () => {
    setup({ skillsActive: true });
    expect(screen.getByRole("button", { name: "3D Orb" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Skille" })).toHaveAttribute("aria-pressed", "true");
  });

  it("w widoku Skille nie ma wyboru układu 2D, nawet gdy tryb to 2D", () => {
    setup({ mode: "2d", skillsActive: true });
    expect(screen.queryByRole("button", { name: "Circle" })).toBeNull();
  });
});

describe("OrbToolbar: przycisk Rutyny", () => {
  it("jest czwartym przyciskiem po Skille, gdy podano onRoutines", () => {
    setup({ routinesActive: false, onRoutines: vi.fn() });
    const names = within(modeGroup())
      .getAllByRole("button")
      .map((b) => b.textContent);
    expect(names).toEqual(["3D Orb", "2D Map", "Skille", "Rutyny"]);
  });

  it("klik Rutyny woła onRoutines, a aktywne Rutyny odznaczają 3D Orb i Skille", async () => {
    const onRoutines = vi.fn();
    setup({ routinesActive: true, onRoutines });
    expect(screen.getByRole("button", { name: "Rutyny" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "3D Orb" })).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(screen.getByRole("button", { name: "Rutyny" }));
    expect(onRoutines).toHaveBeenCalled();
  });

  it("w widoku Rutyny nie ma wyboru układu 2D", () => {
    setup({ mode: "2d", routinesActive: true, onRoutines: vi.fn() });
    expect(screen.queryByRole("button", { name: "Circle" })).toBeNull();
  });
});
