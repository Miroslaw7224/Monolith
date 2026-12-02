import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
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

const DOWN: AppDTO = {
  ...APP,
  id: "portfolio",
  name: "Portfolio",
  url: "http://127.0.0.1:8000",
  running: false,
  canStart: true,
  start: "npm start",
  dir: "~/projects/Portfolio",
};

const json = (body: unknown, ok = true) => ({ ok, json: async () => body });
const list = (...apps: AppDTO[]) => json({ apps, skipped: 0 });

const onRefresh = vi.fn();

beforeEach(() => {
  onRefresh.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const renderFrame = (app: AppDTO, apiFetch = vi.fn(), visible = true) =>
  render(<AppFrame app={app} visible={visible} apiFetch={apiFetch} onRefresh={onRefresh} />);

describe("AppFrame: ramka", () => {
  test("running app renders a sandboxed iframe with the app url", () => {
    const { container } = renderFrame(APP);
    const frame = container.querySelector("iframe");
    expect(frame).not.toBeNull();
    expect(frame?.getAttribute("src")).toBe("http://127.0.0.1:3000");
    expect(frame?.getAttribute("title")).toBe("Gen Podsum");
    expect(frame?.getAttribute("allow")).toContain("clipboard-write");
    const sandbox = frame?.getAttribute("sandbox") ?? "";
    expect(sandbox).toContain("allow-scripts");
    expect(sandbox).not.toContain("allow-top-navigation");
  });

  test("invisible frame is hidden but stays mounted", () => {
    const { container } = renderFrame(APP, vi.fn(), false);
    expect(container.querySelector("iframe")).not.toBeNull();
    expect((container.firstElementChild as HTMLElement).hidden).toBe(true);
  });
});

describe("AppFrame: aplikacja nie działa", () => {
  test("startable app shows command, directory and the Uruchom button", () => {
    const { container } = renderFrame(DOWN);
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByText(/Portfolio nie działa/)).toBeTruthy();
    expect(screen.getByText("npm start").tagName).toBe("CODE");
    expect(screen.getByText("~/projects/Portfolio").tagName).toBe("CODE");
    expect(screen.getByRole("button", { name: "Uruchom" })).toBeEnabled();
  });

  test("app with a command but no valid directory has no button and explains why", () => {
    renderFrame({ ...DOWN, canStart: false });
    expect(screen.queryByRole("button", { name: "Uruchom" })).toBeNull();
    expect(screen.getByText(/Nie można uruchomić z Monolith/)).toBeTruthy();
  });

  test("app without a start command shows the manual hint and no code", () => {
    const { container } = renderFrame({
      ...DOWN,
      canStart: false,
      start: undefined,
      dir: undefined,
    });
    expect(screen.getByText("Uruchom aplikację ręcznie.")).toBeTruthy();
    expect(container.querySelector("code")).toBeNull();
    expect(screen.queryByRole("button", { name: "Uruchom" })).toBeNull();
  });

  test("click sends POST start for the app id and shows the starting state with a disabled button", async () => {
    vi.useFakeTimers();
    const apiFetch = vi.fn().mockResolvedValue(json({ ...DOWN, starting: true }));
    renderFrame(DOWN, apiFetch);
    fireEvent.click(screen.getByRole("button", { name: "Uruchom" }));
    await act(async () => {});
    expect(apiFetch).toHaveBeenCalledWith("/api/apps/portfolio/start", { method: "POST" });
    const button = screen.getByRole("button", { name: "Uruchamianie…" });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    await act(async () => {});
    expect(apiFetch.mock.calls.filter((c) => String(c[0]).endsWith("/start"))).toHaveLength(1);
  });

  test("calls onRefresh once the polled app is running", async () => {
    vi.useFakeTimers();
    const running = { ...DOWN, running: true, startedByMonolith: true };
    const apiFetch = vi
      .fn()
      .mockResolvedValueOnce(json({ ...DOWN, starting: true })) // POST start
      .mockResolvedValueOnce(list({ ...DOWN, starting: true })) // poll 1
      .mockResolvedValue(list(running)); // poll 2+
    renderFrame(DOWN, apiFetch);
    fireEvent.click(screen.getByRole("button", { name: "Uruchom" }));
    await act(async () => {});
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(onRefresh).not.toHaveBeenCalledWith(expect.objectContaining({ running: true }));
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(onRefresh).toHaveBeenCalledWith(running);
  });

  test("after a successful start the tab snapshot is refreshed, so closing it mid-start stops the server", async () => {
    vi.useFakeTimers();
    const started = { ...DOWN, starting: true, startedByMonolith: true };
    const apiFetch = vi.fn().mockResolvedValue(json(started));
    renderFrame(DOWN, apiFetch);
    fireEvent.click(screen.getByRole("button", { name: "Uruchom" }));
    await act(async () => {});
    expect(onRefresh).toHaveBeenCalledWith(started);
  });

  test("shows the last output lines when the launch failed", async () => {
    vi.useFakeTimers();
    const apiFetch = vi
      .fn()
      .mockResolvedValueOnce(json({ ...DOWN, starting: true }))
      .mockResolvedValue(list({ ...DOWN, starting: false, launchError: ["boom"] }));
    renderFrame(DOWN, apiFetch);
    fireEvent.click(screen.getByRole("button", { name: "Uruchom" }));
    await act(async () => {});
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText(/Nie udało się uruchomić/)).toBeTruthy();
    expect(screen.getByText(/boom/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Uruchamianie…" })).toBeNull();
  });

  test("shows a timeout message after 90 s without the port listening", async () => {
    vi.useFakeTimers();
    const apiFetch = vi
      .fn()
      .mockResolvedValueOnce(json({ ...DOWN, starting: true }))
      .mockResolvedValue(list({ ...DOWN, starting: true }));
    renderFrame(DOWN, apiFetch);
    fireEvent.click(screen.getByRole("button", { name: "Uruchom" }));
    await act(async () => {});
    for (let i = 0; i < 46; i += 1) {
      await act(async () => {
        vi.advanceTimersByTime(2000);
      });
    }
    expect(screen.getByText(/nie odpowiada po 90 s/)).toBeTruthy();
    expect(onRefresh).not.toHaveBeenCalledWith(expect.objectContaining({ running: true }));
  });

  test("shows the server error when the start request is rejected", async () => {
    const apiFetch = vi.fn().mockResolvedValue(json({ error: "Katalog niedostępny" }, false));
    renderFrame(DOWN, apiFetch);
    fireEvent.click(screen.getByRole("button", { name: "Uruchom" }));
    await act(async () => {});
    expect(screen.getByText(/Katalog niedostępny/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Uruchom" })).toBeEnabled();
  });

  test("stops polling after unmount", async () => {
    vi.useFakeTimers();
    const apiFetch = vi.fn().mockResolvedValue(json({ ...DOWN, starting: true }));
    const { unmount } = renderFrame(DOWN, apiFetch);
    fireEvent.click(screen.getByRole("button", { name: "Uruchom" }));
    await act(async () => {});
    unmount();
    const calls = apiFetch.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(10000);
    });
    expect(apiFetch.mock.calls.length).toBe(calls);
  });
});
