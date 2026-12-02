# Notatki: ochrona danych (4 poprawki P1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Karta Notatki (Alt+5) nie gubi danych po cichu: błąd ładowania, błąd zapisu, usunięcie i przełączenie w trakcie edycji są widoczne i potwierdzane.

**Architecture:** Logikę zapisu i usuwania przenosimy z `PlanowanieView.tsx` do `useNotesData.ts` (zwraca wynik zamiast połykać błąd). `PlanowanieView` trzyma tylko stan UI (`saving`, `error`) i przekazuje go do `NotesPanel`. Potwierdzenia to `window.confirm` w jednym helperze panelu (najmniejsza zmiana; własny modal poza zakresem).

**Tech Stack:** React 19, Vitest + Testing Library, i18n (`src/i18n/locales/{pl,en}/notes.ts`).

**Spec:** brak osobnego specu. Źródło: krytyka `/impeccable critique` karty Notatki z 2026-12-02, znaleziska F1–F4 (P1). Oceny F1–F4 pochodzą z czytania kodu, nie z przeglądarki; fakty sprawdzone w kodzie przy pisaniu planu: `PlanowanieView.tsx:149-183`, `useNotesData.ts:16-25`, `NotesPanel.tsx:100-115, 194-204, 267-275`.

## Global Constraints

- Polski interfejs i słownik: każdy nowy klucz dodaj do `pl/notes.ts` ORAZ `en/notes.ts` (test i18n pilnuje zgodności kluczy).
- UI importuje z kontekstu tylko `schemas` (`@/contexts/bc_notes/schemas`); nie dotykaj `contexts/`, API ani vaulta.
- Testy tylko z fałszywym `apiFetch`; żadnych zapisów do prawdziwego vaulta (Kodeks ZAPIS-1).
- Test architektury `tests/unit/architecture.static.test.ts` nie zmienia się; jeśli pęka, popraw kod.
- Przed pisaniem kodu każdego zadania przejdź skill `minimalny-kod`. Nie dodawaj zależności.
- Bez zmian wyglądu poza komunikatami (nie ruszamy `notes.css`, poza ewentualną jedną klasą dla komunikatu błędu).

## Review Focus

- Zapis zwraca HTTP 500 lub odrzuca żądanie: tryb edycji zostaje, tekst nietknięty, widać komunikat.
- Dwukrotny szybki klik „Zapisz” / Ctrl+S: drugie żądanie nie startuje, dopóki trwa pierwsze.
- Awaria `GET /api/notes` przy już załadowanej liście: lista zostaje, nie pojawia się „Brak notatek”.
- Użytkownik odpowiada „Anuluj” w oknie potwierdzenia: nic się nie zmienia (notatka, tryb, tekst).
- Nowa pusta notatka (`id: ""`, brak tytułu i treści) nie jest „brudna”: przełączenie bez pytania.
- Notatka niezmieniona po wejściu w edycję: przełączenie bez pytania.

---

### Task 1: Hook `useNotesData` zwraca wyniki i błąd ładowania (F4, część logiki F1)

**Files:**

- Modify: `src/features/notes/useNotesData.ts`
- Test: `tests/unit/features/notes/useNotesData.test.tsx` (nowy)

**Interfaces:**

- Produces (wszystko w `useNotesData.ts`):
  - `type NoteActionResult<T = undefined> = { ok: true; value: T } | { ok: false; error: string }`
  - `UseNotesDataResult` rozszerzony o: `loadError: boolean`, `saveNote: (note: Note) => Promise<NoteActionResult<Note>>`, `deleteNote: (id: string) => Promise<NoteActionResult>`
  - `fetchNotes: () => Promise<void>` bez zmian sygnatury.

- [ ] **Step 1: Napisz czerwone testy** (`renderHook`, fałszywy `apiFetch: vi.fn()`):
  - `fetchNotes` przy `res.ok === true` i tablicy: `notes` = tablica, `loadError === false`.
  - `fetchNotes` przy `res.ok === false` (status 500): `notes` zostają poprzednie (najpierw załaduj 1 notatkę, potem 500), `loadError === true`.
  - `fetchNotes` przy odrzuconym `apiFetch`: `notes` zostają, `loadError === true`; kolejny udany `fetchNotes` ustawia `loadError === false`.
  - `saveNote({id:"",...})` woła `POST /api/notes`, a `saveNote({id:"n1",...})` woła `PUT /api/notes/n1`; przy `ok` wywołuje `fetchNotes` i zwraca `{ ok: true, value }` (przy POST `value` = odpowiedź serwera z `created_at` uzupełnionym `new Date().toISOString()`, jeśli brak; przy PUT `value` = wysłana notatka).
  - `saveNote` przy `res.ok === false` z ciałem `{error:"zły tytuł"}` zwraca `{ ok:false, error:"zły tytuł" }`; bez ciała JSON zwraca `error: "HTTP 500"`; przy odrzuconym `apiFetch` zwraca `{ ok:false, error:<message> }`.
  - `deleteNote("n1")` woła `DELETE /api/notes/n1`; `ok` → `fetchNotes` + `{ ok:true, value: undefined }`; `!res.ok` → `{ ok:false, error:"HTTP 500" }`.

- [ ] **Step 2: Uruchom** `npx vitest run tests/unit/features/notes/useNotesData.test.tsx` → FAIL (brak `saveNote`, `loadError`).

- [ ] **Step 3: Zaimplementuj** w `useNotesData.ts`. `fetchNotes`: `if (!res.ok) throw` → w `catch` ustaw `loadError=true` i NIE zeruj `notes`; po sukcesie `loadError=false`. `saveNote`/`deleteNote`: przenieś treść z `PlanowanieView.tsx:149-183`, zamień połykanie błędów na zwracany `NoteActionResult`; komunikat błędu: `errBody.error ?? \`HTTP ${res.status}\``(ten sam wzorzec co`PlanowanieView.tsx:124-125`).

- [ ] **Step 4: Uruchom** ten sam test → PASS.

- [ ] **Step 5: Commit** (`feat(notes): useNotesData zwraca błąd ładowania i wyniki zapisu/usuwania`).

---

### Task 2: `PlanowanieView` i `NotesPanel`: komunikaty błędu, blokada zapisu, stan ładowania (F1, F4)

**Files:**

- Modify: `src/features/planowanie/PlanowanieView.tsx:70-85, 149-183, ~232-245` (handlery i propsy panelu)
- Modify: `src/features/notes/NotesPanel.tsx` (props, nagłówek akcji, `not-state` listy)
- Modify: `src/i18n/locales/pl/notes.ts`, `src/i18n/locales/en/notes.ts`
- Test: `tests/unit/features/notes/NotesPanel.test.tsx` (dopisz nowy `describe`)

**Interfaces:**

- Consumes: z Task 1 `saveNote`, `deleteNote`, `loadError`, `NoteActionResult`.
- Produces: nowe opcjonalne propsy `NotesPanelProps`: `notesLoadError?: boolean`, `onRetryNotes?: () => void`, `saving?: boolean`, `actionError?: string | null`. Klucze i18n: `notesLoadError` („Nie udało się wczytać notatek”), `notesRetry` („Spróbuj ponownie”), `notesSaving` („Zapisuję…”), `notesSaveFailed` („Nie zapisano: {{message}}”), `notesDeleteFailed` („Nie usunięto: {{message}}”). Wersje EN odpowiednio.

- [ ] **Step 1: Napisz czerwone testy** (`renderPanel`/`baseProps` jak w istniejącym pliku):
  - `notesLoadError` + `notes: []` → widać tekst „Nie udało się wczytać notatek” i przycisk „Spróbuj ponownie”; NIE widać „Brak notatek”; klik wywołuje `onRetryNotes` raz.
  - `notesLoadError` + 1 notatka na liście → lista nadal widoczna, plus komunikat.
  - `actionError: "Nie zapisano: HTTP 500"` → element `role="alert"` z tym tekstem w nagłówku.
  - `saving: true` w trybie edycji → przycisk Zapisz ma `disabled`.
  - Ctrl+S przy `saving: true` → `onSaveNote` NIE wywołane (w trybie edycji bez `saving` wywołane raz, jak dziś).

- [ ] **Step 2: Uruchom** `npx vitest run tests/unit/features/notes/NotesPanel.test.tsx` → FAIL.

- [ ] **Step 3: Zaimplementuj** w `NotesPanel.tsx`: stan pusty listy rozgałęziony na `notesLoadError` (komunikat + przycisk) przed `notes.length === 0`; `disabled={!editing || saving}` na Zapisz; w handlerze Ctrl+S `if (saving) return`; `<p role="alert" className="not-state">{actionError}</p>` w nagłówku, gdy `actionError`. W `PlanowanieView.tsx`: `handleSaveNote` ustawia `saving`, woła `saveNote(selectedNote)`, przy `ok` robi to, co dziś (ustaw `selectedNote` na `value` dla POST, `setNoteEditMode(false)`, czyści `actionError`), przy błędzie ustawia `actionError` przez `t("notes:notesSaveFailed", {message})` i zostawia tryb edycji; analogicznie `handleDeleteNote` z `notesDeleteFailed`; przekaż `notesLoadError={loadError}`, `onRetryNotes={fetchNotes}`.

- [ ] **Step 4: Uruchom** `npx vitest run tests/unit/features/notes tests/unit/i18n` → PASS.

- [ ] **Step 5: Commit** (`feat(notes): komunikaty błędu zapisu, usuwania i ładowania; blokada podwójnego zapisu`).

---

### Task 3: Potwierdzenia: usunięcie i utrata niezapisanej edycji (F2, F3)

**Files:**

- Modify: `src/features/notes/NotesPanel.tsx:100-115, 194-204, 267-275`
- Modify: `src/i18n/locales/pl/notes.ts`, `src/i18n/locales/en/notes.ts`
- Test: `tests/unit/features/notes/NotesPanel.test.tsx`

**Interfaces:**

- Produces: klucze i18n `notesDeleteConfirm` („Usunąć notatkę „{{title}}”? Tej operacji nie da się cofnąć.”), `notesDiscardConfirm` („Masz niezapisane zmiany. Odrzucić je?”) w PL i EN. W `NotesPanel.tsx` lokalne `const isDirty: boolean` i `const confirmDiscard = (): boolean`.
- Reguła `isDirty`: `editing === true` oraz (dla `selectedNote.id === ""`: tytuł lub treść niepuste po `trim()`; dla zapisanej notatki: istnieje w `notes` o tym samym `id` i `title` lub `content` różni się od zapisanej wersji). `confirmDiscard()` zwraca `true`, gdy `!isDirty` albo `window.confirm(t("notes:notesDiscardConfirm"))`.

- [ ] **Step 1: Napisz czerwone testy** (`vi.spyOn(window, "confirm")`):
  - Klik kosza: `confirm` zwraca `false` → `onDeleteNote` NIE wywołane; zwraca `true` → wywołane raz z `id`.
  - Edycja zapisanej notatki ze zmienionym tytułem; klik innej notatki w liście: `confirm` `false` → `setSelectedNote` NIE wywołane; `true` → wywołane z tą notatką i `setNoteEditMode(false)`.
  - To samo dla „Nowa notatka” (`handleCreateNew`) i dla wejścia w dokument NEXUS (`selectNexus`).
  - Edycja bez zmian (treść równa zapisanej) → klik innej notatki NIE woła `confirm`.
  - Nowa pusta notatka (`id: ""`, puste pola) → klik innej notatki NIE woła `confirm`; nowa z tekstem → woła.

- [ ] **Step 2: Uruchom** testy panelu → FAIL.

- [ ] **Step 3: Zaimplementuj** `isDirty` i `confirmDiscard` w `NotesPanel.tsx`; owiń nimi trzy wejścia: `selectNexus`, `handleCreateNew`, `onClick` pliku w liście (`if (!confirmDiscard()) return;` na początku). Kosz: `onClick` pyta `window.confirm(t("notes:notesDeleteConfirm", { title: selectedNote.title || t("notes:notesUntitled") }))`. Dwa różne klucze, bo pytania mają inny sens.

- [ ] **Step 4: Uruchom** `npx vitest run tests/unit/features/notes tests/unit/i18n` → PASS.

- [ ] **Step 5: Commit** (`feat(notes): potwierdzenie usunięcia i ochrona niezapisanej edycji`).

---

### Task 4: Weryfikacja końcowa

**Files:** brak zmian w kodzie.

- [ ] **Step 1:** `/verify` (tsc + vitest + lint przez cursora, skill `verify`). Oczekiwane: wszystko zielone, w tym `tests/unit/architecture.static.test.ts`.
- [ ] **Step 2:** Ręcznie na dev 3100, na KOPII vaulta lub tylko odczyt: otwórz Alt+5, zasymuluj błąd (zatrzymaj API w DevTools: Network → Offline) i sprawdź: komunikat ładowania, komunikat błędu zapisu, pytanie przy przełączeniu i przy koszu. Nie usuwaj i nie zapisuj w prawdziwym vaulcie.
- [ ] **Step 3:** Przejrzyj `git diff --stat`: zmiany tylko w `src/features/notes`, `src/features/planowanie/PlanowanieView.tsx`, `src/i18n/locales`, `tests/unit/features/notes`.

## Poza zakresem (świadomie)

F5–F18 z krytyki (m.in. własny modal zamiast `window.confirm`, pole tagów, skróty, rozmiary tekstu 10–11 px, ukrycie funkcji „wkrótce”, ujednolicenie języka). Osobne decyzje po tych poprawkach.
