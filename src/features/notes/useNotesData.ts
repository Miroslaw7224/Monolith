import { useState, useCallback } from "react";
import type { NoteDto } from "@/contexts/bc_notes/schemas";

export type Note = NoteDto;

export type NoteActionResult<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

export interface UseNotesDataResult {
  notes: Note[];
  /** `true`, gdy ostatnie wczytanie listy się nie udało (lista zostaje taka, jak była). */
  loadError: boolean;
  fetchNotes: () => Promise<void>;
  saveNote: (note: Note) => Promise<NoteActionResult<Note>>;
  deleteNote: (id: string) => Promise<NoteActionResult>;
}

type ApiFetch = (url: string, options?: RequestInit) => Promise<Response>;

async function failureMessage(res: Response): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return body?.error || `HTTP ${res.status}`;
}

export function useNotesData(apiFetch: ApiFetch): UseNotesDataResult {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loadError, setLoadError] = useState(false);

  const fetchNotes = useCallback(async () => {
    try {
      const res = await apiFetch("/api/notes");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setNotes(Array.isArray(data) ? data : []);
      setLoadError(false);
    } catch (err) {
      console.error("Failed to fetch notes", err);
      setLoadError(true);
    }
  }, [apiFetch]);

  const saveNote = useCallback(
    async (note: Note): Promise<NoteActionResult<Note>> => {
      try {
        const isNew = !note.id;
        const res = await apiFetch(isNew ? "/api/notes" : `/api/notes/${note.id}`, {
          method: isNew ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(note),
        });
        if (!res.ok) return { ok: false, error: await failureMessage(res) };
        const data = isNew ? await res.json() : note;
        await fetchNotes();
        return {
          ok: true,
          value: isNew
            ? { ...data, created_at: data.created_at ?? new Date().toISOString() }
            : data,
        };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    },
    [apiFetch, fetchNotes]
  );

  const deleteNote = useCallback(
    async (id: string): Promise<NoteActionResult> => {
      try {
        const res = await apiFetch(`/api/notes/${id}`, { method: "DELETE" });
        if (!res.ok) return { ok: false, error: await failureMessage(res) };
        await fetchNotes();
        return { ok: true, value: undefined };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    },
    [apiFetch, fetchNotes]
  );

  return { notes, loadError, fetchNotes, saveNote, deleteNote };
}
