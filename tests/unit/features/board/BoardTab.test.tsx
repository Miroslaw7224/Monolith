import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardTab } from "@/src/features/board/BoardTab";

vi.mock("@/src/features/board/BoardCanvas", () => ({
  BoardCanvas: ({
    boardId,
    onChange,
  }: {
    boardId: string;
    onChange: (board: { tiles: unknown[]; frames: unknown[]; edges: unknown[] }) => void;
  }) => (
    <button
      type="button"
      data-board={boardId}
      onClick={() =>
        onChange({
          tiles: [{ id: "t", title: "A", note: "", x: 0, y: 0, w: 240, h: 120, frame: null }],
          frames: [],
          edges: [],
        })
      }
    >
      change
    </button>
  ),
}));

const labels = {
  canvas: "Płótno",
  list: "Lista",
  saveFailed: "Nie zapisano zmian",
  loadFailed: "Nie udało się wczytać tablicy",
  retry: "Ponów",
  outside: "Poza ramkami",
  tileTitle: "Tytuł",
  tileNote: "Notatka",
  close: "Zamknij",
};

const tile = { id: "t", title: "A", note: "", x: 0, y: 0, w: 240, h: 120, frame: null };
const doc = (id: string, title: string, tiles: unknown[] = []) => ({
  id,
  title,
  updatedAt: "u",
  tiles,
  frames: [],
  edges: [],
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

type Handler = (init?: RequestInit) => Response | Promise<Response>;
function api(routes: Record<string, Handler>) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const handler = routes[`${init?.method ?? "GET"} ${url}`];
    if (!handler) throw new Error(`unexpected ${init?.method ?? "GET"} ${url}`);
    return handler(init);
  });
}

function renderTab(apiFetch: ReturnType<typeof api>) {
  // `BoardCanvas` jest atrapą i nie czyta etykiet, więc `canvasLabels` bez treści.
  render(<BoardTab apiFetch={apiFetch} labels={labels} canvasLabels={{} as never} />);
}

const list = [
  { id: "a", title: "Alfa", updatedAt: "2" },
  { id: "b", title: "Beta", updatedAt: "1" },
];

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

describe("BoardTab", () => {
  it("opens the board remembered in board-active-id", async () => {
    localStorage.setItem("board-active-id", "b");
    renderTab(
      api({
        "GET /api/boards": () => json(list),
        "GET /api/boards/b": () => json(doc("b", "Beta")),
      })
    );
    expect(await screen.findByRole("button", { name: "change" })).toHaveAttribute(
      "data-board",
      "b"
    );
    expect(screen.getByRole("button", { name: /Beta/ })).toBeInTheDocument();
  });

  it("falls back to the first board when the remembered one is gone", async () => {
    localStorage.setItem("board-active-id", "zz");
    renderTab(
      api({
        "GET /api/boards": () => json(list),
        "GET /api/boards/a": () => json(doc("a", "Alfa")),
      })
    );
    expect(await screen.findByRole("button", { name: "change" })).toHaveAttribute(
      "data-board",
      "a"
    );
    expect(localStorage.getItem("board-active-id")).toBe("a");
  });

  it("a late PUT answer for board A does not change board B on screen", async () => {
    const user = userEvent.setup();
    let releasePut: (r: Response) => void = () => {};
    renderTab(
      api({
        "GET /api/boards": () => json(list),
        "GET /api/boards/a": () => json(doc("a", "Alfa")),
        "GET /api/boards/b": () => json(doc("b", "Beta")),
        "PUT /api/boards/a": () => new Promise<Response>((resolve) => (releasePut = resolve)),
      })
    );
    await user.click(await screen.findByRole("button", { name: "change" }));
    await user.click(screen.getByRole("button", { name: /Alfa/ }));
    await user.click(screen.getByRole("menuitemradio", { name: "Beta" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "change" })).toHaveAttribute("data-board", "b")
    );
    releasePut(json(doc("a", "Alfa", [tile])));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByRole("button", { name: "change" })).toHaveAttribute("data-board", "b");
    expect(screen.getByRole("button", { name: /Beta/ })).toBeInTheDocument();
    expect(screen.getByText(/0 kafel/)).toBeInTheDocument();
  });

  it("a late answer of an older PUT does not undo a newer edit", async () => {
    const user = userEvent.setup();
    const pending: Array<(r: Response) => void> = [];
    renderTab(
      api({
        "GET /api/boards": () => json(list),
        "GET /api/boards/a": () => json(doc("a", "Alfa")),
        "PUT /api/boards/a": () => new Promise<Response>((resolve) => pending.push(resolve)),
      })
    );
    await user.click(await screen.findByRole("button", { name: "change" }));
    await user.click(screen.getByRole("button", { name: "change" }));
    pending[1](json(doc("a", "Alfa", [tile])));
    await waitFor(() => expect(screen.getByText(/1 kafel/)).toBeInTheDocument());
    pending[0](json(doc("a", "Alfa", [])));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByText(/1 kafel/)).toBeInTheDocument();
  });

  it("shows a create button when there are no boards and creates one", async () => {
    const user = userEvent.setup();
    const apiFetch = api({
      "GET /api/boards": () => json([]),
      "POST /api/boards": () => json(doc("n", "Plan"), 201),
    });
    renderTab(apiFetch);
    await user.click(await screen.findByRole("button", { name: "Utwórz tablicę" }));
    await user.type(screen.getByRole("textbox"), "Plan");
    await user.click(screen.getByRole("button", { name: "Utwórz" }));
    expect(await screen.findByRole("button", { name: "change" })).toHaveAttribute(
      "data-board",
      "n"
    );
    expect(apiFetch).toHaveBeenCalledWith(
      "/api/boards",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ title: "Plan" }) })
    );
  });

  it("renames the board", async () => {
    const user = userEvent.setup();
    renderTab(
      api({
        "GET /api/boards": () => json(list),
        "GET /api/boards/a": () => json(doc("a", "Alfa")),
        "PATCH /api/boards/a": () => json(doc("a", "Gamma")),
      })
    );
    await user.click(await screen.findByRole("button", { name: /Alfa/ }));
    await user.click(screen.getByRole("menuitem", { name: "Zmień nazwę" }));
    const input = screen.getByRole("textbox");
    await user.clear(input);
    await user.type(input, "Gamma");
    await user.click(screen.getByRole("button", { name: "Zapisz" }));
    expect(await screen.findByRole("button", { name: /Gamma/ })).toBeInTheDocument();
  });

  it("deleting the current board opens the next one", async () => {
    const user = userEvent.setup();
    const apiFetch = api({
      "GET /api/boards": () => json(list),
      "GET /api/boards/a": () => json(doc("a", "Alfa", [tile])),
      "GET /api/boards/b": () => json(doc("b", "Beta")),
      "DELETE /api/boards/a": () => new Response(null, { status: 204 }),
    });
    renderTab(apiFetch);
    await user.click(await screen.findByRole("button", { name: /Alfa/ }));
    await user.click(screen.getByRole("menuitem", { name: "Usuń tablicę" }));
    expect(screen.getByText("Tablica „Alfa” zniknie razem z kafelkami (1).")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Usuń" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "change" })).toHaveAttribute("data-board", "b")
    );
  });

  it("shows a retry when the list fails", async () => {
    renderTab(api({ "GET /api/boards": () => json({ error: "nope" }, 500) }));
    expect(await screen.findByText("Nie udało się wczytać tablicy")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "change" })).not.toBeInTheDocument();
  });

  it("keeps the change on screen when the save fails", async () => {
    const user = userEvent.setup();
    renderTab(
      api({
        "GET /api/boards": () => json(list),
        "GET /api/boards/a": () => json(doc("a", "Alfa")),
        "PUT /api/boards/a": () => json({ error: "nope" }, 500),
      })
    );
    await user.click(await screen.findByRole("button", { name: "change" }));
    expect(await screen.findByText("Nie zapisano zmian")).toBeInTheDocument();
    expect(screen.getByText(/1 kafel/)).toBeInTheDocument();
  });

  it("downloads the HTML named after the board", async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => "blob:board");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const clicked: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      clicked.push(this.download);
    });
    renderTab(
      api({
        "GET /api/boards": () => json(list),
        "GET /api/boards/a": () => json(doc("a", "Alfa", [tile])),
      })
    );
    await user.click(await screen.findByRole("button", { name: "Pobierz HTML" }));
    expect(clicked[0]).toMatch(/^alfa-\d{4}-\d{2}-\d{2}\.html$/);
    const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0];
    expect(await blob.text()).toContain("<h1>Alfa</h1>");
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it("disables the download for an empty board", async () => {
    renderTab(
      api({
        "GET /api/boards": () => json(list),
        "GET /api/boards/a": () => json(doc("a", "Alfa")),
      })
    );
    expect(await screen.findByRole("button", { name: "Pobierz HTML" })).toBeDisabled();
  });
});
