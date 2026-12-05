import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AppIcon } from "@/src/components/AppIcon";

describe("AppIcon", () => {
  afterEach(() => cleanup());

  it("emoji daje span z tekstem", () => {
    const { container } = render(<AppIcon icon="🔥" />);
    const span = container.querySelector("span[aria-hidden='true']");
    expect(span).not.toBeNull();
    expect(span?.textContent).toBe("🔥");
    expect(container.querySelector("img")).toBeNull();
  });

  it("ścieżka '/x.png' daje img z src", () => {
    const { container } = render(<AppIcon icon="/x.png" />);
    const img = container.querySelector("img.app-icon");
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute("src", "/x.png");
    expect(container.querySelector("span")).toBeNull();
  });
});
