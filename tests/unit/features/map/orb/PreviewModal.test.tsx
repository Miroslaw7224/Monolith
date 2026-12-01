import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PreviewModal } from "@/src/features/map/orb/PreviewModal";

afterEach(() => cleanup());

describe("PreviewModal", () => {
  it("renderuje markdown jako HTML pod tytułem", async () => {
    render(
      <PreviewModal
        target={{ title: "Alfa", load: async () => "## Nagłówek\n\nTekst **ważny**" }}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByRole("dialog", { name: "Alfa" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Nagłówek" })).toBeInTheDocument();
    expect(screen.getByText("ważny").tagName).toBe("STRONG");
  });

  it("surowy HTML ze źródła jest escapowany", async () => {
    render(
      <PreviewModal
        target={{ title: "X", load: async () => '<img src=x onerror="alert(1)">' }}
        onClose={vi.fn()}
      />
    );
    expect(await screen.findByText(/<img src=x/)).toBeInTheDocument();
    expect(document.querySelector(".orb-modal img")).toBeNull();
  });

  it("null = treść ukryta (projekt etatowy), błąd = komunikat", async () => {
    const { unmount } = render(
      <PreviewModal target={{ title: "B", load: async () => null }} onClose={vi.fn()} />
    );
    expect(await screen.findByText(/Projekt firmowy/)).toBeInTheDocument();
    unmount();
    render(
      <PreviewModal
        target={{ title: "C", load: () => Promise.reject(new Error("x")) }}
        onClose={vi.fn()}
      />
    );
    expect(await screen.findByText("Nie udało się wczytać treści.")).toBeInTheDocument();
  });

  it("Zamknij, Esc i klik w tło zamykają; Esc nie wychodzi poza modal", async () => {
    const onClose = vi.fn();
    const onWindowKey = vi.fn();
    window.addEventListener("keydown", onWindowKey);
    render(<PreviewModal target={{ title: "A", load: async () => "t" }} onClose={onClose} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Zamknij" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    fireEvent.mouseDown(document.querySelector(".orb-modal-overlay")!);
    fireEvent.mouseDown(screen.getByRole("dialog"));
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(onWindowKey).not.toHaveBeenCalled();
    window.removeEventListener("keydown", onWindowKey);
  });
});
