import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import "@/src/i18n";
import type { AppDTO } from "@/contexts/bc_apps/schemas";
import { AppFrame } from "@/src/features/app-tabs/AppFrame";

const APP: AppDTO = {
  id: "gen",
  name: "Gen Podsum",
  url: "http://127.0.0.1:3000",
  icon: "G",
  running: true,
  startedByMonolith: false,
  starting: false,
  canStart: false,
};

afterEach(cleanup);

describe("AppFrame", () => {
  test("running app renders a sandboxed iframe with the app url", () => {
    const { container } = render(<AppFrame app={APP} visible />);
    const frame = container.querySelector("iframe");
    expect(frame).not.toBeNull();
    expect(frame?.getAttribute("src")).toBe("http://127.0.0.1:3000");
    expect(frame?.getAttribute("title")).toBe("Gen Podsum");
    expect(frame?.getAttribute("allow")).toContain("clipboard-write");
    const sandbox = frame?.getAttribute("sandbox") ?? "";
    expect(sandbox).toContain("allow-scripts");
    expect(sandbox).not.toContain("allow-top-navigation");
  });

  test("stopped app with start shows message and command, no iframe", () => {
    const { container } = render(
      <AppFrame app={{ ...APP, running: false, start: "bash start.sh" }} visible />
    );
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByText(/Gen Podsum nie działa/)).toBeTruthy();
    expect(screen.getByText("bash start.sh").tagName).toBe("CODE");
  });

  test("stopped app without start shows manual hint, no iframe", () => {
    const { container } = render(<AppFrame app={{ ...APP, running: false }} visible />);
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByText("Uruchom aplikację ręcznie.")).toBeTruthy();
    expect(container.querySelector("code")).toBeNull();
  });

  test("invisible frame is hidden but stays mounted", () => {
    const { container } = render(<AppFrame app={APP} visible={false} />);
    expect(container.querySelector("iframe")).not.toBeNull();
    expect((container.firstElementChild as HTMLElement).hidden).toBe(true);
  });
});
