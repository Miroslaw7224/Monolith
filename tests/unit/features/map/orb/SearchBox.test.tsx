import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchBox } from "@/src/features/map/orb/SearchBox";

afterEach(() => cleanup());

const items = [{ i: 0, id: "Knowledge/abc", label: "abc" }];

describe("SearchBox: reset", () => {
  it("zmiana resetKey czyści zapytanie i trafienia", async () => {
    const onHits = vi.fn();
    const props = { items, onHits, onFly: vi.fn(), onPick: vi.fn() };
    const { rerender } = render(<SearchBox {...props} resetKey={0} />);
    const input = screen.getByRole("searchbox");
    await userEvent.setup().type(input, "ab");
    expect(input).toHaveValue("ab");
    onHits.mockClear();
    rerender(<SearchBox {...props} resetKey={1} />);
    expect(input).toHaveValue("");
    expect(onHits).toHaveBeenLastCalledWith(null);
  });
});
