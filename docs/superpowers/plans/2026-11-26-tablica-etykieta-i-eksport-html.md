# Tablica: etykieta kafelka i eksport HTML — plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** mała etykieta nad tytułem kafelka oraz przycisk „Pobierz HTML” z plikiem (schemat + pełne opisy).

**Architecture:** etykieta to opcjonalne pole `label` w `bc_board` (model, zod, DTO); UI w `src/features/board/`.
Eksport działa tylko w kliencie: czyste funkcje w `src/features/board/boardExport.ts`, przycisk w `BoardTab`.

**Tech Stack:** TypeScript, zod, React, Vitest + Testing Library.

Spec: `docs/superpowers/specs/2026-11-26-tablica-eksport-html-design.md`.

---

### Task 1: pole `label` w `bc_board`

**Files:** Modify `contexts/bc_board/models.ts`, `contexts/bc_board/schemas.ts`; Test `tests/unit/contexts/board/` (plik testów schematu obok istniejących, nazwa wg sąsiadów).

- [ ] Test (czerwony): `parseBoard` z kafelkiem bez `label` → `tiles[0]` bez klucza `label`; `label: "  Switch "` → `"Switch"`;
      `label: "  "` → brak klucza; `label` 101 znaków → `success: false`.
- [ ] Implementacja: `BoardTile.label?: string`; zod `label: z.string().max(100).optional()`; `normalizeBoard`:
      `const label = tile.label?.trim(); return { ...rest, ...(label ? { label } : {}) }`; `BoardTileDto.label?: string`.
- [ ] `npx vitest run tests/unit/contexts/board` → PASS; commit `feat(tablica): opcjonalna etykieta kafelka w modelu`.

### Task 2: `updateTileText` z etykietą

**Files:** Modify `src/features/board/boardActions.ts:82-97`; Test `tests/unit/features/board/boardActions.test.ts`.

- [ ] Test: `updateTileText(b, id, "T", "N", " Code ")` → `label: "Code"`; `…, "")` → brak klucza `label`;
      bez 5. argumentu → etykieta bez zmian; etykieta 150 znaków → ucięta do 100.
- [ ] Implementacja: parametr `label?: string`; `undefined` → bez zmian; inaczej przycięcie, `slice(0, 100)`, pusta usuwa klucz.
- [ ] Test PASS; commit.

### Task 3: etykieta w UI (kafelek, okno, lista)

**Files:** Modify `TileNode.tsx`, `TileDialog.tsx`, `BoardList.tsx`, `BoardTab.tsx` (przekazanie `label` do
`updateTileText` i etykiety pola), `board.css`, `src/i18n/locales/{pl,en}/planning.ts` (`boardTileLabel`);
Tests `BoardCanvas.test.tsx` / `BoardDialogs.test.tsx` / `BoardList.test.tsx`.

- [ ] Testy: kafelek z `label: "Switch"` renderuje `.plo-tile__label` z „Switch”, bez etykiety elementu nie ma;
      w `TileDialog` wpisanie „Code” w pole „Etykieta” i zapis → `onSave` z `label: "Code"`; `BoardList` pokazuje etykietę.
- [ ] Implementacja: `TileDialog` prop `labelLabel`, stan `label`, `<input maxLength={100}>` nad tytułem,
      `onSave({ label: label.trim().slice(0, 100), title, note })`. CSS `.plo-tile__label`, `.plo-board-item__label`:
      `font-family: var(--font-mono); font-size: 10px; text-transform: uppercase; letter-spacing: .06em;
color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`.
- [ ] Testy PASS; commit.

### Task 4: `boardExport.ts`

**Files:** Create `src/features/board/boardExport.ts`; Test `tests/unit/features/board/boardExport.test.ts`.

Interfejs:

```ts
export type BoardExportLabels = {
  title: string;
  exportedAt: string;
  next: string;
  outside: string;
};
export type ExportTile = BoardTileDto & { n: number };
export type ExportSection = { id: string; title: string; tiles: ExportTile[] };
export function orderBoard(board: BoardDto, outside: string): ExportSection[];
export function boardToHtml(board: BoardDto, labels: BoardExportLabels, exportedAt: Date): string;
export function exportFileName(prefix: string, date: Date): string;
export function downloadBoardHtml(html: string, fileName: string): void;
```

- [ ] Testy (czerwone): wszystkie przypadki ze specu, część 2 „Testy”, plus etykieta w opisach i brak etykiety w SVG.
- [ ] Implementacja według specu (escape `& < > " '`, SVG z `viewBox` obrysu ±40, grot `<marker>`, CSS inline,
      bez `<script>`).
- [ ] Test PASS; commit.

### Task 5: przycisk w `BoardTab`

**Files:** Modify `BoardTab.tsx`, i18n `planning` (pl, en: `boardExportButton`, `boardExportFilePrefix`,
`boardExportTitle`, `boardExportedAt`, `boardExportNext`); Test `tests/unit/features/board/BoardTab.test.tsx`.

- [ ] Test: klik „Pobierz HTML” → `URL.createObjectURL` dostaje `Blob` z `type` `text/html;charset=utf-8`, link ma
      `download` pasujące do `/^tablica-\d{4}-\d{2}-\d{2}\.html$/`; pusta tablica → przycisk `disabled`.
- [ ] Implementacja; test PASS; commit.

### Task 6: dokumentacja, weryfikacja, migracja

- [ ] `docs/nexus-vault-formaty-yaml.md`, sekcja Tablica: pola kafelka (`id, title, note, label?, x, y, w, h, frame`).
- [ ] `/verify` (tsc + vitest + lint) przez cursora.
- [ ] Migracja `Vault/Board/board.json` (kopia w scratchpadzie): `X · Y` → `label X`, `title Y`; walidacja `parseBoard`.
