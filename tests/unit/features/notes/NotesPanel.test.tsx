import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Widok odczytu nie montuje edytora; dynamiczny import zastępujemy pustym komponentem.
vi.mock("next/dynamic", () => ({ default: () => () => null }));

import { NotesPanel, type NotesPanelProps } from "@/src/features/notes/NotesPanel";

afterEach(() => cleanup());

const note = (content: string) => ({
  id: "n1",
  title: "T",
  content,
  created_at: "2026-03-02T10:00:00.000Z",
});

function renderPanel(content: string) {
  const props: NotesPanelProps = {
    notes: [note(content)],
    selectedNote: note(content),
    setSelectedNote: vi.fn(),
    noteEditMode: false,
    setNoteEditMode: vi.fn(),
    onSaveNote: vi.fn(async () => {}),
    onDeleteNote: vi.fn(),
    newNote: "Nowa notatka",
    noteTitlePlaceholder: "Tytuł",
    noteContentPlaceholder: "Zacznij pisać",
    noteCancelEdit: "Anuluj",
    saveNote: "Zapisz",
    noteEdit: "Edytuj",
    deleteNote: "Usuń",
  };
  return render(<NotesPanel {...props} />);
}

describe("NotesPanel read view renders Markdown", () => {
  it("renders inline Markdown as HTML", () => {
    const { container } = renderPanel("**gruby** tekst");
    expect(container.querySelector("strong")?.textContent).toBe("gruby");
  });

  it("escapes raw HTML instead of executing it", () => {
    const { container } = renderPanel("<script>alert(1)</script>");
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain("<script>alert(1)</script>");
  });

  it("shows the placeholder for an empty note", () => {
    const { container } = renderPanel("");
    expect(container.textContent).toContain("Zacznij pisać");
  });
});

describe("NotesPanel layout wg makiety 05", () => {
  const baseProps = (over: Partial<NotesPanelProps> = {}): NotesPanelProps => ({
    notes: [
      {
        ...note("---\ntagi: [architektura, decyzje]\nstatus: ok\n---\nTreść **A**"),
        id: "a",
        title: "Alfa",
      },
      { ...note("Inna treść"), id: "b", title: "Beta" },
    ],
    selectedNote: null,
    setSelectedNote: vi.fn(),
    noteEditMode: false,
    setNoteEditMode: vi.fn(),
    onSaveNote: vi.fn(async () => {}),
    onDeleteNote: vi.fn(),
    newNote: "Nowa notatka",
    noteTitlePlaceholder: "Tytuł",
    noteContentPlaceholder: "Zacznij pisać",
    noteCancelEdit: "Anuluj",
    saveNote: "Zapisz",
    noteEdit: "Edytuj",
    deleteNote: "Usuń",
    ...over,
  });

  it("pokazuje cztery kafle statystyk z liczbą notatek i Inboxem", () => {
    const { container } = render(<NotesPanel {...baseProps({ inboxOpen: 5 })} />);
    const tiles = container.querySelectorAll(".not-tiles .tile");
    expect(tiles).toHaveLength(4);
    expect(tiles[0].textContent).toContain("2");
    expect(tiles[3].textContent).toContain("5");
  });

  it("filtr zawęża listę po tytule", () => {
    const { container, getByLabelText } = render(<NotesPanel {...baseProps()} />);
    fireEvent.change(getByLabelText("Filtruj notatki"), { target: { value: "beta" } });
    const names = [...container.querySelectorAll(".not-file__name")].map((n) => n.textContent);
    expect(names).toEqual(["Beta"]);
  });

  it("chip tagu filtruje notatki po tagu z frontmattera", () => {
    const { container, getByText } = render(<NotesPanel {...baseProps()} />);
    fireEvent.click(getByText("#architektura"));
    const names = [...container.querySelectorAll(".not-file__name")].map((n) => n.textContent);
    expect(names).toEqual(["Alfa"]);
  });

  it("pokazuje frontmatter, metadane i puste stany wkrótce dla wybranej notatki", () => {
    const props = baseProps();
    const { container } = render(<NotesPanel {...baseProps({ selectedNote: props.notes[0] })} />);
    expect(container.querySelector(".not-frontmatter")?.textContent).toContain("status: ok");
    expect(container.querySelector("strong")?.textContent).toBe("A");
    expect(container.querySelector(".not-kv")?.textContent).toContain("#architektura #decyzje");
    expect(container.textContent).toContain("Wkrótce: indeks linków");
  });

  it("Zapisz (Ctrl+S) jest nieaktywny w podglądzie i wywołuje zapis skrótem w edycji", () => {
    const onSaveNote = vi.fn(async () => {});
    const props = baseProps();
    const { getByRole, rerender } = render(
      <NotesPanel {...props} selectedNote={props.notes[1]} onSaveNote={onSaveNote} />
    );
    expect((getByRole("button", { name: /Zapisz/ }) as HTMLButtonElement).disabled).toBe(true);
    rerender(
      <NotesPanel {...props} selectedNote={props.notes[1]} noteEditMode onSaveNote={onSaveNote} />
    );
    expect((getByRole("button", { name: /Zapisz/ }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    expect(onSaveNote).toHaveBeenCalledTimes(1);
  });

  it("zakładka Split włącza edycję i podgląd obok siebie", () => {
    const setNoteEditMode = vi.fn();
    const props = baseProps();
    const { getByRole, container, rerender } = render(
      <NotesPanel {...props} selectedNote={props.notes[1]} setNoteEditMode={setNoteEditMode} />
    );
    fireEvent.click(getByRole("tab", { name: "Split" }));
    expect(setNoteEditMode).toHaveBeenCalledWith(true);
    rerender(
      <NotesPanel
        {...props}
        selectedNote={props.notes[1]}
        noteEditMode
        setNoteEditMode={setNoteEditMode}
      />
    );
    expect(container.querySelector(".not-sheet--split .not-prose")).not.toBeNull();
    expect(container.querySelector(".not-title-input")).not.toBeNull();
  });
});

describe("NotesPanel: błędy i blokada zapisu", () => {
  const saved = { ...note("treść"), id: "a", title: "Alfa" };
  const props = (over: Partial<NotesPanelProps> = {}): NotesPanelProps => ({
    notes: [saved],
    selectedNote: saved,
    setSelectedNote: vi.fn(),
    noteEditMode: true,
    setNoteEditMode: vi.fn(),
    onSaveNote: vi.fn(async () => {}),
    onDeleteNote: vi.fn(),
    newNote: "Nowa notatka",
    noteTitlePlaceholder: "Tytuł",
    noteContentPlaceholder: "Zacznij pisać",
    noteCancelEdit: "Anuluj",
    saveNote: "Zapisz",
    noteEdit: "Edytuj",
    deleteNote: "Usuń",
    ...over,
  });

  it("błąd ładowania przy pustej liście pokazuje komunikat i ponowienie, nie „Brak notatek”", () => {
    const onRetryNotes = vi.fn();
    const { container, getByText } = render(
      <NotesPanel
        {...props({ notes: [], selectedNote: null, notesLoadError: true, onRetryNotes })}
      />
    );
    expect(container.textContent).toContain("Nie udało się wczytać notatek");
    expect(container.textContent).not.toContain("Brak notatek");
    expect(container.querySelector('[role="alert"]')?.className).toContain("not-error");
    // Bez udawania, że notatek jest 0: ani licznik w nagłówku, ani kafle statystyk.
    expect(container.querySelector(".not-tiles")).toBeNull();
    expect(container.querySelector(".not-sub")?.textContent).toBe("Nie udało się wczytać notatek");
    fireEvent.click(getByText("Spróbuj ponownie"));
    expect(onRetryNotes).toHaveBeenCalledTimes(1);
  });

  it("błąd ładowania przy niepustej liście zostawia listę i pokazuje komunikat", () => {
    const { container } = render(<NotesPanel {...props({ notesLoadError: true })} />);
    expect(container.querySelector(".not-file__name")?.textContent).toBe("Alfa");
    expect(container.textContent).toContain("Nie udało się wczytać notatek");
  });

  it("actionError trafia do elementu role=alert", () => {
    const { getByRole } = render(
      <NotesPanel {...props({ actionError: "Nie zapisano: HTTP 500" })} />
    );
    expect(getByRole("alert").textContent).toBe("Nie zapisano: HTTP 500");
    expect(getByRole("alert").className).toContain("not-error");
    expect(getByRole("alert").closest("header")).toBeNull();
  });

  it("w trakcie zapisu przycisk Zapisz jest zablokowany", () => {
    const { getByText } = render(<NotesPanel {...props({ saving: true })} />);
    expect((getByText(/^Zapisz/).closest("button") as HTMLButtonElement).disabled).toBe(true);
  });

  it("Ctrl+S zapisuje w edycji, ale nie w trakcie zapisu", () => {
    const onSaveNote = vi.fn(async () => {});
    const first = render(<NotesPanel {...props({ onSaveNote })} />);
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    expect(onSaveNote).toHaveBeenCalledTimes(1);
    first.unmount();
    const second = vi.fn(async () => {});
    render(<NotesPanel {...props({ onSaveNote: second, saving: true })} />);
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    expect(second).not.toHaveBeenCalled();
  });
});

describe("NotesPanel: potwierdzenia", () => {
  const alfa = { ...note("treść"), id: "a", title: "Alfa" };
  const beta = { ...note("inna"), id: "b", title: "Beta" };
  const props = (over: Partial<NotesPanelProps> = {}): NotesPanelProps => ({
    notes: [alfa, beta],
    selectedNote: alfa,
    setSelectedNote: vi.fn(),
    noteEditMode: false,
    setNoteEditMode: vi.fn(),
    onSaveNote: vi.fn(async () => {}),
    onDeleteNote: vi.fn(),
    newNote: "Nowa notatka",
    noteTitlePlaceholder: "Tytuł",
    noteContentPlaceholder: "Zacznij pisać",
    noteCancelEdit: "Anuluj",
    saveNote: "Zapisz",
    noteEdit: "Edytuj",
    deleteNote: "Usuń",
    ...over,
  });
  const dirty = { ...alfa, title: "Alfa zmieniona" };
  const confirmBtn = (name: string) => within(screen.getByRole("dialog")).getByText(name);

  it("kosz otwiera własne okno: Wróć nie usuwa, Usuń usuwa", () => {
    const onDeleteNote = vi.fn();
    render(<NotesPanel {...props({ onDeleteNote })} />);
    fireEvent.click(screen.getByLabelText("Usuń"));
    expect(screen.getByRole("dialog").textContent).toContain("Alfa");
    fireEvent.click(confirmBtn("Wróć"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onDeleteNote).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText("Usuń"));
    fireEvent.click(confirmBtn("Usuń"));
    expect(onDeleteNote).toHaveBeenCalledExactlyOnceWith("a");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("zmiana notatki w trakcie edycji ze zmianami pyta; Wróć zostawia wszystko", () => {
    const setSelectedNote = vi.fn();
    const setNoteEditMode = vi.fn();
    render(
      <NotesPanel
        {...props({ selectedNote: dirty, noteEditMode: true, setSelectedNote, setNoteEditMode })}
      />
    );
    fireEvent.click(screen.getByText("Beta"));
    fireEvent.click(confirmBtn("Wróć"));
    expect(setSelectedNote).not.toHaveBeenCalled();
    expect(setNoteEditMode).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Beta"));
    fireEvent.click(confirmBtn("Odrzuć zmiany"));
    expect(setSelectedNote).toHaveBeenCalledExactlyOnceWith(beta);
    expect(setNoteEditMode).toHaveBeenCalledWith(false);
  });

  it("„Nowa notatka” w trakcie edycji ze zmianami też pyta", () => {
    const setSelectedNote = vi.fn();
    render(<NotesPanel {...props({ selectedNote: dirty, noteEditMode: true, setSelectedNote })} />);
    fireEvent.click(screen.getByText("Nowa notatka"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(setSelectedNote).not.toHaveBeenCalled();
  });

  it("edycja bez zmian nie pyta", () => {
    const setSelectedNote = vi.fn();
    render(<NotesPanel {...props({ selectedNote: alfa, noteEditMode: true, setSelectedNote })} />);
    fireEvent.click(screen.getByText("Beta"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(setSelectedNote).toHaveBeenCalledWith(beta);
  });

  it("pusta nowa notatka nie pyta, nowa z tekstem pyta", () => {
    const empty = { id: "", title: "", content: "", created_at: "" };
    const setSelectedNote = vi.fn();
    const first = render(
      <NotesPanel {...props({ selectedNote: empty, noteEditMode: true, setSelectedNote })} />
    );
    fireEvent.click(first.getByText("Beta"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(setSelectedNote).toHaveBeenCalledTimes(1);
    first.unmount();
    render(
      <NotesPanel
        {...props({
          selectedNote: { ...empty, content: "coś" },
          noteEditMode: true,
          setSelectedNote,
        })}
      />
    );
    fireEvent.click(screen.getByText("Beta"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(setSelectedNote).toHaveBeenCalledTimes(1);
  });

  it("poza edycją, ale z niezapisaną zmianą, przełączenie nadal pyta", () => {
    const setSelectedNote = vi.fn();
    render(
      <NotesPanel {...props({ selectedNote: dirty, noteEditMode: false, setSelectedNote })} />
    );
    fireEvent.click(screen.getByText("Beta"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(setSelectedNote).not.toHaveBeenCalled();
  });

  it("Anuluj w edycji bez zmian przywraca zapisaną wersję bez pytania", () => {
    const setSelectedNote = vi.fn();
    const setNoteEditMode = vi.fn();
    render(
      <NotesPanel
        {...props({ selectedNote: alfa, noteEditMode: true, setSelectedNote, setNoteEditMode })}
      />
    );
    fireEvent.click(screen.getByText("Anuluj"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(setSelectedNote).toHaveBeenCalledExactlyOnceWith(alfa);
    expect(setNoteEditMode).toHaveBeenCalledWith(false);
  });

  it("Anuluj w edycji ze zmianami pyta, a po zgodzie przywraca zapisaną wersję", () => {
    const setSelectedNote = vi.fn();
    const setNoteEditMode = vi.fn();
    render(
      <NotesPanel
        {...props({ selectedNote: dirty, noteEditMode: true, setSelectedNote, setNoteEditMode })}
      />
    );
    fireEvent.click(screen.getByText("Anuluj"));
    expect(setSelectedNote).not.toHaveBeenCalled();
    fireEvent.click(confirmBtn("Odrzuć zmiany"));
    expect(setSelectedNote).toHaveBeenCalledExactlyOnceWith(alfa);
    expect(setNoteEditMode).toHaveBeenCalledWith(false);
  });

  it("bez wybranej notatki tryb edycji nie włącza przycisku Zapisz", () => {
    render(<NotesPanel {...props({ selectedNote: null, noteEditMode: true })} />);
    expect((screen.getByText(/^Zapisz/).closest("button") as HTMLButtonElement).disabled).toBe(
      true
    );
  });
});
