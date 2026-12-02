import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import i18n from "@/src/i18n";

import { AppsRow } from "@/src/features/home/AppsRow";

const APP = {
  id: "design-os",
  name: "Design OS",
  url: "http://127.0.0.1:3102",
  icon: "🎨",
  running: true,
};

const ok = (apps: unknown[]) => ({ ok: true, json: async () => ({ apps, skipped: 0 }) });

const onOpenApp = vi.fn();

beforeEach(() => {
  onOpenApp.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("AppsRow", () => {
  test("renders nothing when list is empty", async () => {
    const apiFetch = vi.fn().mockResolvedValue(ok([]));
    const { container } = render(<AppsRow apiFetch={apiFetch} onOpenApp={onOpenApp} />);
    await act(async () => {});
    expect(apiFetch).toHaveBeenCalledWith("/api/apps");
    expect(container).toBeEmptyDOMElement();
  });

  test("renders nothing when request fails", async () => {
    const apiFetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    const { container } = render(<AppsRow apiFetch={apiFetch} onOpenApp={onOpenApp} />);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });

  test("running app: click calls onOpenApp with the app", async () => {
    render(<AppsRow apiFetch={vi.fn().mockResolvedValue(ok([APP]))} onOpenApp={onOpenApp} />);
    expect(await screen.findByText("Moje aplikacje")).toBeTruthy();
    const button = screen.getByRole("button", { name: /Design OS/ });
    expect(button.getAttribute("data-running")).toBe("true");
    fireEvent.click(button);
    expect(onOpenApp).toHaveBeenCalledWith(APP);
  });

  test("stopped app: button stays clickable, click opens the tab, title shows hint", async () => {
    render(
      <AppsRow
        apiFetch={vi.fn().mockResolvedValue(ok([{ ...APP, running: false }]))}
        onOpenApp={onOpenApp}
      />
    );
    const button = await screen.findByRole("button", { name: /Design OS/ });
    expect(button.getAttribute("data-running")).toBe("false");
    expect(button).not.toBeDisabled();
    expect(button.getAttribute("title")).toBe("nie działa: kliknij, by zobaczyć, jak uruchomić");
    fireEvent.click(button);
    expect(onOpenApp).toHaveBeenCalledWith({ ...APP, running: false });
  });

  test("refreshes status on interval while tab visible", async () => {
    vi.useFakeTimers();
    const apiFetch = vi.fn().mockResolvedValue(ok([APP]));
    render(<AppsRow apiFetch={apiFetch} onOpenApp={onOpenApp} />);
    await act(async () => {});
    expect(apiFetch).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(apiFetch).toHaveBeenCalledTimes(2);
  });

  test("english label", async () => {
    await i18n.changeLanguage("en");
    render(<AppsRow apiFetch={vi.fn().mockResolvedValue(ok([APP]))} onOpenApp={onOpenApp} />);
    expect(await screen.findByText("My apps")).toBeTruthy();
  });
});
