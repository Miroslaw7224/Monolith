import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardSwitcher } from "@/src/features/board/BoardSwitcher";

afterEach(() => cleanup());

const boards = [
  { id: "a", title: "Alfa", updatedAt: "2" },
  { id: "b", title: "Beta", updatedAt: "1" },
];

function setup() {
  const handlers = { onSelect: vi.fn(), onCreate: vi.fn(), onRename: vi.fn(), onDelete: vi.fn() };
  render(<BoardSwitcher boards={boards} activeId="b" {...handlers} />);
  return handlers;
}

describe("BoardSwitcher", () => {
  it("shows the active title and lists boards with the active one checked", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: /Beta/ }));
    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((item) => item.textContent)).toEqual(["Alfa", "Beta"]);
    expect(items[1]).toHaveAttribute("aria-checked", "true");
    expect(items[0]).toHaveAttribute("aria-checked", "false");
  });

  it("selects another board and closes", async () => {
    const user = userEvent.setup();
    const handlers = setup();
    await user.click(screen.getByRole("button", { name: /Beta/ }));
    await user.click(screen.getByRole("menuitemradio", { name: "Alfa" }));
    expect(handlers.onSelect).toHaveBeenCalledWith("a");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("calls create, rename and delete", async () => {
    const user = userEvent.setup();
    const handlers = setup();
    for (const [name, handler] of [
      ["+ Nowa tablica", handlers.onCreate],
      ["Zmień nazwę", handlers.onRename],
      ["Usuń tablicę", handlers.onDelete],
    ] as const) {
      await user.click(screen.getByRole("button", { name: /Beta/ }));
      await user.click(screen.getByRole("menuitem", { name }));
      expect(handler).toHaveBeenCalledTimes(1);
    }
  });

  it("closes on Escape", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: /Beta/ }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
