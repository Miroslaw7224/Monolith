import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { NodeProps } from "@xyflow/react";
import { TileNode, type TileFlowNode } from "@/src/features/board/TileNode";

vi.mock("@xyflow/react", () => ({
  NodeResizer: () => null,
  Handle: () => null,
  Position: { Left: "left", Right: "right" },
}));

afterEach(() => cleanup());

function renderTile(label?: string) {
  const tile = {
    id: "t",
    title: "Routing",
    note: "",
    ...(label ? { label } : {}),
    x: 0,
    y: 0,
    w: 280,
    h: 110,
    frame: null,
  };
  const props = {
    id: "t",
    data: { tile, onDelete: vi.fn() },
    selected: false,
  } as unknown as NodeProps<TileFlowNode>;
  return render(<TileNode {...props} />);
}

describe("TileNode label", () => {
  it("shows the label above the title", () => {
    const { container } = renderTile("Switch");
    const label = container.querySelector(".plo-tile__label");
    expect(label).toHaveTextContent("Switch");
    expect(label?.compareDocumentPosition(container.querySelector(".plo-tile__title")!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it("renders no label line without a label", () => {
    const { container } = renderTile();
    expect(container.querySelector(".plo-tile__label")).toBeNull();
  });
});
