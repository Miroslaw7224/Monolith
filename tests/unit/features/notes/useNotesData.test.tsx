import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { TFn } from "@/src/i18n";
import { describeNoteFailure, useNotesData, type Note } from "@/src/features/notes/useNotesData";

const NOTE = { id: "n1", title: "T", content: "C", created_at: "2026-03-02T10:00:00.000Z" };

const res = (ok: boolean, body: unknown, status = ok ? 200 : 500) =>
  ({ ok, status, json: async () => body }) as unknown as Response;

describe("useNotesData: ładowanie", () => {
  it("ładuje listę i nie ustawia błędu", async () => {
    const apiFetch = vi.fn(async () => res(true, [NOTE]));
    const { result } = renderHook(() => useNotesData(apiFetch));
    await act(() => result.current.fetchNotes());
    expect(result.current.notes).toEqual([NOTE]);
    expect(result.current.loadError).toBe(false);
  });

  it("przy HTTP 500 zostawia poprzednią listę i ustawia błąd", async () => {
    const apiFetch = vi
      .fn()
      .mockResolvedValueOnce(res(true, [NOTE]))
      .mockResolvedValueOnce(res(false, { error: "x" }));
    const { result } = renderHook(() => useNotesData(apiFetch));
    await act(() => result.current.fetchNotes());
    await act(() => result.current.fetchNotes());
    expect(result.current.notes).toEqual([NOTE]);
    expect(result.current.loadError).toBe(true);
  });

  it("przy odrzuconym żądaniu zostawia listę, a kolejny udany odczyt czyści błąd", async () => {
    const apiFetch = vi
      .fn()
      .mockResolvedValueOnce(res(true, [NOTE]))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(res(true, [NOTE]));
    const { result } = renderHook(() => useNotesData(apiFetch));
    await act(() => result.current.fetchNotes());
    await act(() => result.current.fetchNotes());
    expect(result.current.notes).toEqual([NOTE]);
    expect(result.current.loadError).toBe(true);
    await act(() => result.current.fetchNotes());
    expect(result.current.loadError).toBe(false);
  });
});

describe("useNotesData: saveNote", () => {
  it("nowa notatka idzie POST-em, odświeża listę i zwraca odpowiedź serwera z created_at", async () => {
    const apiFetch = vi.fn(async (url: string, init?: RequestInit) =>
      init?.method === "POST" ? res(true, { id: "n2", title: "N", content: "" }) : res(true, [NOTE])
    );
    const { result } = renderHook(() => useNotesData(apiFetch));
    let out: Awaited<ReturnType<typeof result.current.saveNote>> | undefined;
    await act(async () => {
      out = await result.current.saveNote({ id: "", title: "N", content: "", created_at: "" });
    });
    expect(apiFetch).toHaveBeenCalledWith(
      "/api/notes",
      expect.objectContaining({ method: "POST" })
    );
    expect(apiFetch).toHaveBeenCalledWith("/api/notes");
    expect(out).toMatchObject({ ok: true, value: { id: "n2", title: "N" } });
    expect((out as { value: Note }).value.created_at).toBeTruthy();
  });

  it("istniejąca notatka idzie PUT-em i zwraca wysłaną wartość", async () => {
    const apiFetch = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === "PUT" ? res(true, {}) : res(true, [NOTE])
    );
    const { result } = renderHook(() => useNotesData(apiFetch));
    let out: Awaited<ReturnType<typeof result.current.saveNote>> | undefined;
    await act(async () => {
      out = await result.current.saveNote(NOTE);
    });
    expect(apiFetch).toHaveBeenCalledWith(
      "/api/notes/n1",
      expect.objectContaining({ method: "PUT" })
    );
    expect(out).toEqual({ ok: true, value: NOTE });
    expect(apiFetch).toHaveBeenCalledWith("/api/notes");
  });

  it("błąd HTTP z ciałem zwraca komunikat serwera", async () => {
    const apiFetch = vi.fn(async () => res(false, { error: "zły tytuł" }, 400));
    const { result } = renderHook(() => useNotesData(apiFetch));
    let out: Awaited<ReturnType<typeof result.current.saveNote>> | undefined;
    await act(async () => {
      out = await result.current.saveNote(NOTE);
    });
    expect(out).toEqual({ ok: false, error: "zły tytuł", status: 400 });
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it("błąd HTTP bez ciała JSON zwraca HTTP <status>", async () => {
    const apiFetch = vi.fn(
      async () =>
        ({
          ok: false,
          status: 500,
          json: async () => Promise.reject(new Error("x")),
        }) as unknown as Response
    );
    const { result } = renderHook(() => useNotesData(apiFetch));
    let out: Awaited<ReturnType<typeof result.current.saveNote>> | undefined;
    await act(async () => {
      out = await result.current.saveNote(NOTE);
    });
    expect(out).toEqual({ ok: false, error: "HTTP 500", status: 500 });
  });

  it("puste albo nullowe ciało błędu też daje HTTP <status>", async () => {
    for (const body of [null, { error: "" }]) {
      const apiFetch = vi.fn(async () => res(false, body, 502));
      const { result } = renderHook(() => useNotesData(apiFetch));
      let out: Awaited<ReturnType<typeof result.current.saveNote>> | undefined;
      await act(async () => {
        out = await result.current.saveNote(NOTE);
      });
      expect(out).toEqual({ ok: false, error: "HTTP 502", status: 502 });
    }
  });

  it("odrzucone żądanie zwraca komunikat wyjątku", async () => {
    const apiFetch = vi.fn(async () => {
      throw new Error("offline");
    });
    const { result } = renderHook(() => useNotesData(apiFetch));
    let out: Awaited<ReturnType<typeof result.current.saveNote>> | undefined;
    await act(async () => {
      out = await result.current.saveNote(NOTE);
    });
    expect(out).toEqual({ ok: false, error: "offline" });
  });
});

describe("useNotesData: deleteNote", () => {
  it("DELETE ok odświeża listę i zwraca ok", async () => {
    const apiFetch = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === "DELETE" ? res(true, {}) : res(true, [])
    );
    const { result } = renderHook(() => useNotesData(apiFetch));
    let out: Awaited<ReturnType<typeof result.current.deleteNote>> | undefined;
    await act(async () => {
      out = await result.current.deleteNote("n1");
    });
    expect(apiFetch).toHaveBeenCalledWith("/api/notes/n1", { method: "DELETE" });
    expect(apiFetch).toHaveBeenCalledWith("/api/notes");
    expect(out).toEqual({ ok: true, value: undefined });
  });

  it("DELETE z HTTP 500 zwraca błąd i nie odświeża listy", async () => {
    const apiFetch = vi.fn(async () => res(false, {}, 500));
    const { result } = renderHook(() => useNotesData(apiFetch));
    let out: Awaited<ReturnType<typeof result.current.deleteNote>> | undefined;
    await act(async () => {
      out = await result.current.deleteNote("n1");
    });
    expect(out).toEqual({ ok: false, error: "HTTP 500", status: 500 });
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });
});

describe("describeNoteFailure", () => {
  const t = ((key: string, opts?: Record<string, unknown>) =>
    opts ? key + ":" + JSON.stringify(opts) : key) as unknown as TFn;

  it("brak statusu (sieć) daje komunikat o braku połączenia", () => {
    expect(describeNoteFailure({ error: "Failed to fetch" }, t)).toBe("notes:notesErrNetwork");
  });

  it("5xx daje komunikat o błędzie serwera ze statusem", () => {
    expect(describeNoteFailure({ error: "HTTP 500", status: 500 }, t)).toBe(
      'notes:notesErrServer:{"status":500}'
    );
  });

  it("4xx zwraca tekst błędu z serwera", () => {
    expect(describeNoteFailure({ error: "zły tytuł", status: 400 }, t)).toBe("zły tytuł");
  });
});
