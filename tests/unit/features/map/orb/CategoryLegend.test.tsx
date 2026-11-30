import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CategoryLegend } from "@/src/features/map/orb/CategoryLegend";

afterEach(() => cleanup());

const clusters = [
  { id: "knowledge:testing", label: "testing", color: "#ffd23f", count: 34 },
  { id: "ai-2030", label: "AI-2030", color: "#c77dff", count: 3 },
];

describe("CategoryLegend", () => {
  it("klik izoluje kategorię, ponowny klik zdejmuje izolację", async () => {
    const onIsolate = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <CategoryLegend clusters={clusters} isolated={null} onIsolate={onIsolate} />
    );
    const btn = screen.getByRole("button", { name: /testing.*34/ });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    await user.click(btn);
    expect(onIsolate).toHaveBeenCalledWith(0);
    rerender(<CategoryLegend clusters={clusters} isolated={0} onIsolate={onIsolate} />);
    expect(screen.getByRole("button", { name: /testing.*34/ })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await user.click(screen.getByRole("button", { name: /testing.*34/ }));
    expect(onIsolate).toHaveBeenLastCalledWith(null);
  });
});
