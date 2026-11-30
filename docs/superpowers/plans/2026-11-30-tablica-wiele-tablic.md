# Tablica: wiele tablic — plan wdrożenia

> **For agentic workers:** Implement this plan task-by-task with the `subagent-driven-development` or `executing-plans` skill. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Karta Tablica obsługuje wiele niezależnych tablic (`Board/<id>.json`), przełączanych menu w nagłówku.

**Architecture:** `contexts/bc_board` dostaje listę, tworzenie, odczyt, zapis, zmianę nazwy i usuwanie tablicy po `id`
(wzór `bc_mind_maps`). Stara trasa `/api/board` znika, nowe to `/api/boards` i `/api/boards/[id]`. `BoardTab` trzyma
listę i `activeIdRef`; odpowiedź serwera trafia na ekran tylko dla bieżącej tablicy. Nowy `BoardSwitcher` to menu
w nagłówku. Jednorazowy skrypt `scripts/migrate-board-multi.ts` dopisuje `title` do istniejącego `Board/board.json`.

**Tech Stack:** Next.js 14 (route handlers), zod, React 18, Vitest + Testing Library, tsx.

Spec: `docs/superpowers/specs/2026-11-30-tablica-wiele-tablic-design.md`.

---

## Mapa plików

| Plik                                                                                         | Zmiana                                                                    |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `contexts/bc_board/models.ts`                                                                | `StoredBoard` z `id`, `title`, datami; `BoardSummary`                     |
| `contexts/bc_board/schemas.ts`                                                               | `BoardTitleSchema`, ciała create/rename, `BoardSummaryDto`, `BoardDocDto` |
| `contexts/bc_board/repositories.ts`                                                          | przepisany: wiele plików, `ID_PATTERN`                                    |
| `contexts/bc_board/services.ts`                                                              | cienka warstwa nad nowym repo                                             |
| `contexts/bc_board/router.ts`                                                                | 6 handlerów z `id`                                                        |
| `app/api/boards/route.ts`, `app/api/boards/[id]/route.ts`                                    | nowe re-eksporty                                                          |
| `app/api/board/route.ts`                                                                     | usunięty                                                                  |
| `scripts/migrate-board-multi/run.ts`, `scripts/migrate-board-multi.ts`                       | logika migracji + CLI                                                     |
| `src/features/board/boardViewport.ts`, `BoardCanvas.tsx`                                     | klucz widoku per `id`, prop `boardId`                                     |
| `src/features/board/boardExport.ts`                                                          | `exportFileName(title, date, fallback)`                                   |
| `src/features/board/FrameNameDialog.tsx`                                                     | opcjonalny prop `chip`                                                    |
| `src/features/board/BoardSwitcher.tsx`                                                       | nowe menu                                                                 |
| `src/features/board/boardActive.ts`                                                          | `board-active-id` w localStorage                                          |
| `src/features/board/BoardTab.tsx`                                                            | lista, przełączanie, okna, pusty stan                                     |
| `src/features/board/board.css`                                                               | style menu                                                                |
| `src/i18n/locales/{pl,en}/planning.ts`                                                       | nowe klucze                                                               |
| testy w `tests/unit/contexts/bc_board/`, `tests/unit/features/board/`, `tests/unit/scripts/` | jak niżej                                                                 |
| `docs/nexus-vault-formaty-yaml.md`, `docs/mockups/karty/STAN-W-KODZIE.md`                    | opis formatu                                                              |

Test architektury (`tests/unit/architecture.static.test.ts`) bez zmian. Zapisy w testach tylko przez `setupTempVault()`.

Polecenia sprawdzające (zleca się je pomocnikowi `cursor`, `--tier light`):
`npx vitest run <ścieżki>`, `npx tsc --noEmit`, `npm run lint`.

---

### Task 1: Schematy tytułu i DTO tablicy

**Files:**

- Modify: `contexts/bc_board/models.ts`, `contexts/bc_board/schemas.ts`
- Test: `tests/unit/contexts/bc_board/schemas.test.ts` (dopisać `describe`)

- [ ] **Step 1: Test (czerwony)** — dopisz na końcu `schemas.test.ts` (import uzupełnij o nowe nazwy):

```ts
import {
  BoardTitleSchema,
  CreateBoardBodySchema,
  toBoardDocDto,
  toBoardSummaryDto,
} from "@/contexts/bc_board/schemas";

describe("BoardTitleSchema", () => {
  it("trims the title", () => {
    expect(BoardTitleSchema.parse(" Plan ")).toBe("Plan");
  });
  it("rejects a blank title", () => {
    expect(BoardTitleSchema.safeParse("  ").success).toBe(false);
  });
  it("rejects 101 characters and accepts 100", () => {
    expect(BoardTitleSchema.safeParse("a".repeat(101)).success).toBe(false);
    expect(BoardTitleSchema.safeParse("a".repeat(100)).success).toBe(true);
  });
  it("CreateBoardBodySchema needs a title", () => {
    expect(CreateBoardBodySchema.safeParse({}).success).toBe(false);
    expect(CreateBoardBodySchema.parse({ title: " X " })).toEqual({ title: "X" });
  });
});

describe("board doc DTO", () => {
  it("maps meta and content", () => {
    const meta = { id: "b1", title: "Plan", updatedAt: "2026-11-30T10:00:00.000Z" };
    expect(toBoardDocDto(meta, { tiles: [], frames: [], edges: [] })).toEqual({
      ...meta,
      tiles: [],
      frames: [],
      edges: [],
    });
    expect(toBoardSummaryDto({ ...meta, createdAt: "x" } as never)).toEqual(meta);
  });
});
```

- [ ] **Step 2:** `npx vitest run tests/unit/contexts/bc_board/schemas.test.ts` → FAIL (brak eksportów).

- [ ] **Step 3: Implementacja.** `models.ts` — zamień `StoredBoard` i dopisz `BoardSummary`:

```ts
export interface BoardSummary {
  id: string;
  title: string;
  updatedAt: string;
}

/** Plik `Board/<id>.json`: metadane sprawdzone w repozytorium, zawartość waliduje `parseBoard` w `schemas`. */
export type StoredBoard = BoardSummary & {
  createdAt: string;
  tiles: unknown;
  frames: unknown;
  edges: unknown;
};
```

`schemas.ts` — w sekcji wejścia (po `BoardBodySchema`):

```ts
export const BoardTitleSchema = z.string().trim().min(1).max(100);
export const CreateBoardBodySchema = z.object({ title: BoardTitleSchema });
export const RenameBoardBodySchema = CreateBoardBodySchema;
```

w sekcji wyjścia (import typu `BoardSummary` z `./models`):

```ts
export type BoardSummaryDto = { id: string; title: string; updatedAt: string };
export type BoardDocDto = BoardDto & BoardSummaryDto;

export function toBoardSummaryDto(summary: BoardSummary): BoardSummaryDto {
  return { id: summary.id, title: summary.title, updatedAt: summary.updatedAt };
}

export function toBoardDocDto(meta: BoardSummary, board: Board): BoardDocDto {
  return { ...toBoardSummaryDto(meta), ...toBoardDto(board) };
}
```

`EMPTY_BOARD` zostaje (używa go UI jako stan początkowy tylko do czasu Task 9; potem usuń, jeśli nieużywany).

- [ ] **Step 4:** ten sam test → PASS.
- [ ] **Step 5:** commit `feat(tablica): schematy tytułu i DTO wielu tablic` (tsc może jeszcze pękać w repo/services — to naprawia Task 2–3; commituj razem z Task 2, jeśli wolisz zielony tsc na każdym commicie).

### Task 2: Repozytorium wielu tablic

**Files:**

- Modify: `contexts/bc_board/repositories.ts` (przepisany)
- Test: `tests/unit/contexts/bc_board/repositories.test.ts` (przepisany)

- [ ] **Step 1: Test (czerwony)** — cały plik:

```ts
// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  createBoard,
  deleteBoard,
  getBoard,
  listBoards,
  renameBoard,
  saveBoard,
} from "@/contexts/bc_board/repositories";
import { setupTempVault } from "../../helpers/tempVault";

const vault = setupTempVault();
const CONTENT = { tiles: [{ id: "t1" }], frames: [], edges: [] };

function file(id: string, extra: Record<string, unknown>) {
  vault.write(`Board/${id}.json`, JSON.stringify({ ...CONTENT, ...extra }));
}

describe("board repository", () => {
  it("lists boards newest first, skipping corrupt files and files without a title", async () => {
    file("a", {
      title: "A",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    file("b", {
      title: "B",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-02-01T00:00:00.000Z",
    });
    file("old", { updatedAt: "2026-03-01T00:00:00.000Z" });
    vault.write("Board/broken.json", "{");
    vault.write("Board/notes.txt", "x");
    expect(await listBoards()).toEqual([
      { id: "b", title: "B", updatedAt: "2026-02-01T00:00:00.000Z" },
      { id: "a", title: "A", updatedAt: "2026-01-01T00:00:00.000Z" },
    ]);
  });

  it("returns an empty list when Board/ does not exist", async () => {
    expect(await listBoards()).toEqual([]);
  });

  it("createBoard writes an empty board with the title", async () => {
    const created = await createBoard("Plan");
    expect(created.id).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    const stored = JSON.parse(vault.read(`Board/${created.id}.json`)!);
    expect(stored).toMatchObject({ title: "Plan", tiles: [], frames: [], edges: [] });
    expect(stored.createdAt).toBe(stored.updatedAt);
    expect(await getBoard(created.id)).toEqual({ id: created.id, ...stored });
  });

  it("saveBoard keeps title and createdAt and bumps updatedAt", async () => {
    file("a", {
      title: "A",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    const saved = await saveBoard("a", { tiles: [], frames: [], edges: [] });
    const stored = JSON.parse(vault.read("Board/a.json")!);
    expect(stored).toMatchObject({ title: "A", createdAt: "2026-01-01T00:00:00.000Z", tiles: [] });
    expect(stored.updatedAt).not.toBe("2026-01-01T00:00:00.000Z");
    expect(saved).toEqual({ id: "a", ...stored });
  });

  it("renameBoard changes only the title", async () => {
    file("a", {
      title: "A",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    await renameBoard("a", "Nowa");
    expect(JSON.parse(vault.read("Board/a.json")!)).toMatchObject({ title: "Nowa", ...CONTENT });
  });

  it("deleteBoard removes the file", async () => {
    file("a", { title: "A", createdAt: "x", updatedAt: "x" });
    await deleteBoard("a");
    expect(vault.read("Board/a.json")).toBeNull();
  });

  it("unknown and unsafe ids are not found", async () => {
    expect(await getBoard("nope")).toBeNull();
    expect(await getBoard("../x")).toBeNull();
    for (const id of ["nope", "../x"]) {
      await expect(saveBoard(id, { tiles: [], frames: [], edges: [] })).rejects.toMatchObject({
        status: 404,
      });
      await expect(renameBoard(id, "X")).rejects.toMatchObject({ status: 404 });
      await expect(deleteBoard(id)).rejects.toMatchObject({ status: 404 });
    }
  });

  it("reading a corrupt file names the file", async () => {
    vault.write("Board/a.json", "{");
    await expect(getBoard("a")).rejects.toThrow(/Board\/a\.json/);
    file("b", { updatedAt: "x" });
    await expect(getBoard("b")).rejects.toThrow(/Board\/b\.json/);
  });
});
```

Sprawdź w `lib/errors.ts`, jak `DomainError` nazywa pole statusu (`status` albo `statusCode`) i dopasuj `toMatchObject`.
Sprawdź też, czy `vault.read` zwraca `null` dla brakującego pliku (`tests/unit/helpers/tempVault.ts`).

- [ ] **Step 2:** `npx vitest run tests/unit/contexts/bc_board/repositories.test.ts` → FAIL.

- [ ] **Step 3: Implementacja** — cały `repositories.ts`:

```ts
import { DomainError } from "@/lib/errors";
import type { Board, BoardSummary, StoredBoard } from "./models";
import {
  deleteVaultFile,
  listVaultFiles,
  readVaultFile,
  updateVaultFile,
  writeVaultFile,
} from "@/lib/nexus/vault-fs";
import { generateId, nowIso } from "@/lib/nexus/record-helpers";

const DIR = "Board";
/** `id` pochodzi z URL, więc ścieżkę budujemy tylko z bezpiecznego identyfikatora. */
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const NOT_FOUND = "Board not found";

const relOf = (id: string): string => `${DIR}/${id}.json`;

function parseStored(id: string, text: string): StoredBoard {
  const rel = relOf(id);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Nie można odczytać pliku ${rel}: ${reason}`);
  }
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(`Nie można odczytać pliku ${rel}: oczekiwano obiektu JSON`);
  }
  const record = data as Record<string, unknown>;
  const title = typeof record.title === "string" ? record.title.trim() : "";
  if (title.length === 0 || title.length > 100) {
    throw new Error(`Nie można odczytać pliku ${rel}: brak poprawnego pola title`);
  }
  const updatedAt = typeof record.updatedAt === "string" ? record.updatedAt : "";
  const createdAt = typeof record.createdAt === "string" ? record.createdAt : updatedAt;
  return {
    id,
    title,
    createdAt,
    updatedAt,
    tiles: record.tiles,
    frames: record.frames,
    edges: record.edges,
  };
}

/** Stała kolejność kluczy w pliku; `id` to nazwa pliku, więc nie trafia do środka. */
function serialize(stored: StoredBoard): string {
  const { title, tiles, frames, edges, createdAt, updatedAt } = stored;
  return JSON.stringify({ title, tiles, frames, edges, createdAt, updatedAt }, null, 2) + "\n";
}

function notFound(): DomainError {
  return new DomainError(NOT_FOUND, 404);
}

export async function listBoards(): Promise<BoardSummary[]> {
  const boards: BoardSummary[] = [];
  for (const name of listVaultFiles(DIR)) {
    if (!name.endsWith(".json")) continue;
    const id = name.slice(0, -".json".length);
    if (!ID_PATTERN.test(id)) continue;
    const file = readVaultFile(relOf(id));
    if (file === null) continue;
    try {
      const { title, updatedAt } = parseStored(id, file.text);
      boards.push({ id, title, updatedAt });
    } catch {
      // uszkodzony plik nie blokuje listy; bezpośredni odczyt (`getBoard`) zgłasza błąd z nazwą pliku
    }
  }
  return boards.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getBoard(id: string): Promise<StoredBoard | null> {
  if (!ID_PATTERN.test(id)) return null;
  const file = readVaultFile(relOf(id));
  if (file === null) return null;
  return parseStored(id, file.text);
}

export async function createBoard(title: string): Promise<StoredBoard> {
  const taken = new Set(listVaultFiles(DIR).map((name) => name.replace(/\.json$/, "")));
  const id = generateId(taken);
  const now = nowIso();
  const stored: StoredBoard = {
    id,
    title,
    tiles: [],
    frames: [],
    edges: [],
    createdAt: now,
    updatedAt: now,
  };
  writeVaultFile(relOf(id), serialize(stored), { expected: null });
  return stored;
}

async function update(
  id: string,
  change: (stored: StoredBoard) => StoredBoard
): Promise<StoredBoard> {
  if (!ID_PATTERN.test(id)) throw notFound();
  let next: StoredBoard | null = null;
  await updateVaultFile(relOf(id), (current) => {
    if (current === null) throw notFound();
    next = { ...change(parseStored(id, current)), updatedAt: nowIso() };
    return serialize(next);
  });
  return next!;
}

/** Nadpisuje zawartość (ostatni wygrywa); `title` i `createdAt` zostają. */
export async function saveBoard(id: string, board: Board): Promise<StoredBoard> {
  return update(id, (stored) => ({ ...stored, ...board }));
}

export async function renameBoard(id: string, title: string): Promise<StoredBoard> {
  return update(id, (stored) => ({ ...stored, title }));
}

/** `ConflictError` (zmiana zewnętrzna między odczytem a usunięciem) idzie dalej jako 409. */
export async function deleteBoard(id: string): Promise<void> {
  if (!ID_PATTERN.test(id)) throw notFound();
  const file = readVaultFile(relOf(id));
  if (file === null) throw notFound();
  deleteVaultFile(relOf(id), { expected: file.version });
}
```

Jeśli `listVaultFiles` rzuca dla brakującego katalogu, owiń wywołanie w `listBoards`/`createBoard` (test „returns an
empty list” to wychwyci); w `bc_mind_maps` działa bez tego.

- [ ] **Step 4:** test → PASS.

### Task 3: Serwisy, router i trasy

**Files:**

- Modify: `contexts/bc_board/services.ts`, `contexts/bc_board/router.ts`
- Create: `app/api/boards/route.ts`, `app/api/boards/[id]/route.ts`
- Delete: `app/api/board/route.ts`
- Test: `tests/unit/contexts/bc_board/services.test.ts`, `tests/unit/contexts/bc_board/router.test.ts` (przepisane)

- [ ] **Step 1: Testy (czerwone).**

`services.test.ts` (cały plik):

```ts
// @vitest-environment node
import { describe, it, expect } from "vitest";
import * as services from "@/contexts/bc_board/services";
import { setupTempVault } from "../../helpers/tempVault";

setupTempVault();
const board = {
  tiles: [{ id: "t1", title: "A", note: "", x: 0, y: 0, w: 240, h: 120, frame: null }],
  frames: [],
  edges: [],
};

describe("bc_board services", () => {
  it("creates, saves, renames, lists and deletes a board", async () => {
    const created = await services.createBoard("Plan");
    await services.saveBoard(created.id, board);
    await services.renameBoard(created.id, "Plan 2");
    expect(await services.getBoard(created.id)).toMatchObject({ title: "Plan 2", ...board });
    expect((await services.listBoards()).map((b) => b.title)).toEqual(["Plan 2"]);
    await services.deleteBoard(created.id);
    expect(await services.listBoards()).toEqual([]);
  });

  it("returns null for an unknown board", async () => {
    expect(await services.getBoard("nope")).toBeNull();
  });
});
```

`router.test.ts` (cały plik):

```ts
// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { DomainError } from "@/lib/errors";

const svc = vi.hoisted(() => ({
  listBoards: vi.fn(),
  getBoard: vi.fn(),
  createBoard: vi.fn(),
  saveBoard: vi.fn(),
  renameBoard: vi.fn(),
  deleteBoard: vi.fn(),
}));
vi.mock("@/contexts/bc_board/services", () => svc);

import { GET as LIST, POST } from "@/app/api/boards/route";
import { GET, PUT, PATCH, DELETE } from "@/app/api/boards/[id]/route";

const tile = { id: "t1", title: "A", note: "", x: 0, y: 0, w: 240, h: 120, frame: null };
const meta = { id: "b1", title: "Plan", createdAt: "c", updatedAt: "u" };
const stored = { ...meta, tiles: [tile], frames: [], edges: [] };
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

function req(method: string, body?: unknown): NextRequest {
  return new NextRequest("http://localhost/api/boards", {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("/api/boards", () => {
  it("GET lists summaries", async () => {
    svc.listBoards.mockResolvedValue([{ id: "b1", title: "Plan", updatedAt: "u" }]);
    const res = await LIST();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: "b1", title: "Plan", updatedAt: "u" }]);
  });

  it("POST creates with a trimmed title", async () => {
    svc.createBoard.mockResolvedValue({ ...meta, tiles: [], frames: [], edges: [] });
    const res = await POST(req("POST", { title: " Plan " }));
    expect(res.status).toBe(201);
    expect(svc.createBoard).toHaveBeenCalledWith("Plan");
    expect(await res.json()).toEqual({
      id: "b1",
      title: "Plan",
      updatedAt: "u",
      tiles: [],
      frames: [],
      edges: [],
    });
  });

  it("POST rejects a blank title", async () => {
    const res = await POST(req("POST", { title: "  " }));
    expect(res.status).toBe(400);
    expect(svc.createBoard).not.toHaveBeenCalled();
  });
});

describe("/api/boards/[id]", () => {
  it("GET returns the board", async () => {
    svc.getBoard.mockResolvedValue(stored);
    const res = await GET(req("GET"), ctx("b1"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      id: "b1",
      title: "Plan",
      updatedAt: "u",
      tiles: [tile],
      frames: [],
      edges: [],
    });
  });

  it("GET 404 for an unknown board", async () => {
    svc.getBoard.mockResolvedValue(null);
    expect((await GET(req("GET"), ctx("nope"))).status).toBe(404);
  });

  it("GET 400 for corrupt content", async () => {
    svc.getBoard.mockResolvedValue({ ...stored, tiles: [{ ...tile, w: 10 }] });
    const res = await GET(req("GET"), ctx("b1"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Tile or frame is too small" });
  });

  it("PUT saves normalized content", async () => {
    svc.saveBoard.mockImplementation(async (_id: string, board: object) => ({ ...meta, ...board }));
    const res = await PUT(
      req("PUT", { tiles: [{ ...tile, title: " A " }], frames: [], edges: [] }),
      ctx("b1")
    );
    expect(res.status).toBe(200);
    expect(svc.saveBoard).toHaveBeenCalledWith("b1", { tiles: [tile], frames: [], edges: [] });
    expect((await res.json()).title).toBe("Plan");
  });

  it("PUT 400 for a too small tile and does not save", async () => {
    const res = await PUT(
      req("PUT", { tiles: [{ ...tile, w: 10 }], frames: [], edges: [] }),
      ctx("b1")
    );
    expect(res.status).toBe(400);
    expect(svc.saveBoard).not.toHaveBeenCalled();
  });

  it("PUT/PATCH/DELETE 404 for an unknown board", async () => {
    svc.saveBoard.mockRejectedValue(new DomainError("Board not found", 404));
    svc.renameBoard.mockRejectedValue(new DomainError("Board not found", 404));
    svc.deleteBoard.mockRejectedValue(new DomainError("Board not found", 404));
    expect((await PUT(req("PUT", { tiles: [], frames: [], edges: [] }), ctx("x"))).status).toBe(
      404
    );
    expect((await PATCH(req("PATCH", { title: "X" }), ctx("x"))).status).toBe(404);
    expect((await DELETE(req("DELETE"), ctx("x"))).status).toBe(404);
  });

  it("PATCH renames", async () => {
    svc.renameBoard.mockResolvedValue({ ...stored, title: "Nowa" });
    const res = await PATCH(req("PATCH", { title: " Nowa " }), ctx("b1"));
    expect(res.status).toBe(200);
    expect(svc.renameBoard).toHaveBeenCalledWith("b1", "Nowa");
    expect((await res.json()).title).toBe("Nowa");
  });

  it("DELETE returns 204", async () => {
    svc.deleteBoard.mockResolvedValue(undefined);
    const res = await DELETE(req("DELETE"), ctx("b1"));
    expect(res.status).toBe(204);
    expect(svc.deleteBoard).toHaveBeenCalledWith("b1");
  });
});
```

- [ ] **Step 2:** `npx vitest run tests/unit/contexts/bc_board` → FAIL.

- [ ] **Step 3: Implementacja.** `services.ts`:

```ts
import * as repositories from "./repositories";
import type { Board, BoardSummary, StoredBoard } from "./models";

export async function listBoards(): Promise<BoardSummary[]> {
  return repositories.listBoards();
}

/** Surowy plik albo `null`; zawartość waliduje router przez `parseBoard`. */
export async function getBoard(id: string): Promise<StoredBoard | null> {
  return repositories.getBoard(id);
}

export async function createBoard(title: string): Promise<StoredBoard> {
  return repositories.createBoard(title);
}

/** Zawartość już zwalidowana i znormalizowana w routerze. */
export async function saveBoard(id: string, board: Board): Promise<StoredBoard> {
  return repositories.saveBoard(id, board);
}

export async function renameBoard(id: string, title: string): Promise<StoredBoard> {
  return repositories.renameBoard(id, title);
}

export async function deleteBoard(id: string): Promise<void> {
  return repositories.deleteBoard(id);
}
```

`router.ts` (cały):

```ts
import { NextRequest, NextResponse } from "next/server";
import { DomainError } from "@/lib/errors";
import { handleServiceError } from "@/lib/http/apiError";
import { parseBody } from "@/lib/http/parseBody";
import type { StoredBoard } from "./models";
import {
  BoardBodySchema,
  CreateBoardBodySchema,
  RenameBoardBodySchema,
  normalizeBoard,
  parseBoard,
  toBoardDocDto,
  toBoardSummaryDto,
} from "./schemas";
import * as services from "./services";

type RouteContext = { params: Promise<{ id: string }> };

function docResponse(stored: StoredBoard, status = 200): NextResponse {
  const parsed = parseBoard(stored);
  if (parsed.success === false) throw new DomainError(parsed.message, 400);
  return NextResponse.json(toBoardDocDto(stored, parsed.board), { status });
}

export async function listBoards(): Promise<NextResponse> {
  try {
    return NextResponse.json((await services.listBoards()).map(toBoardSummaryDto));
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function createBoard(request: NextRequest): Promise<NextResponse> {
  const parsed = await parseBody(request, CreateBoardBodySchema);
  if (parsed.success === false) return parsed.response;
  try {
    return docResponse(await services.createBoard(parsed.data.title), 201);
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function getBoardById(
  _request: NextRequest,
  ctx: RouteContext
): Promise<NextResponse> {
  const { id } = await ctx.params;
  try {
    const stored = await services.getBoard(id);
    if (stored === null) throw new DomainError("Board not found", 404);
    return docResponse(stored);
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function putBoardById(request: NextRequest, ctx: RouteContext): Promise<NextResponse> {
  const { id } = await ctx.params;
  const parsed = await parseBody(request, BoardBodySchema);
  if (parsed.success === false) return parsed.response;
  try {
    return docResponse(await services.saveBoard(id, normalizeBoard(parsed.data)));
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function patchBoardById(
  request: NextRequest,
  ctx: RouteContext
): Promise<NextResponse> {
  const { id } = await ctx.params;
  const parsed = await parseBody(request, RenameBoardBodySchema);
  if (parsed.success === false) return parsed.response;
  try {
    return docResponse(await services.renameBoard(id, parsed.data.title));
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function deleteBoardById(
  _request: NextRequest,
  ctx: RouteContext
): Promise<NextResponse> {
  const { id } = await ctx.params;
  try {
    await services.deleteBoard(id);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleServiceError(err);
  }
}
```

`docResponse` po `parseBoard` odrzuca klucze spoza zawartości, a `toBoardDocDto` bierze z `stored` tylko `id`, `title`,
`updatedAt` (bez `createdAt`). Sprawdź, jak `bc_mind_maps/router.ts` zwraca 204 przy DELETE, i zrób tak samo.

`app/api/boards/route.ts`:

```ts
export { listBoards as GET, createBoard as POST } from "@/contexts/bc_board/router";
export const dynamic = "force-dynamic";
```

`app/api/boards/[id]/route.ts`:

```ts
export {
  getBoardById as GET,
  putBoardById as PUT,
  patchBoardById as PATCH,
  deleteBoardById as DELETE,
} from "@/contexts/bc_board/router";
export const dynamic = "force-dynamic";
```

`git rm app/api/board/route.ts`.

- [ ] **Step 4:** `npx vitest run tests/unit/contexts/bc_board tests/unit/architecture.static.test.ts` → PASS.
- [ ] **Step 5:** commit Task 1–3: `feat(tablica): API wielu tablic (/api/boards)`.

### Task 4: Skrypt migracji

**Files:**

- Create: `scripts/migrate-board-multi/run.ts`, `scripts/migrate-board-multi.ts`
- Test: `tests/unit/scripts/migrate-board-multi.test.ts`

- [ ] **Step 1: Test (czerwony):**

```ts
// @vitest-environment node
import { describe, expect, it } from "vitest";
import { migrateBoardMulti } from "@/scripts/migrate-board-multi/run";
import { setupTempVault } from "../helpers/tempVault";

const vault = setupTempVault();
const FILE = "Board/board.json";
const tiles = [{ id: "t1", title: "A", note: "", x: 0, y: 0, w: 240, h: 120, frame: null }];

describe("migrateBoardMulti", () => {
  it("adds title and createdAt and keeps the content", () => {
    vault.write(
      FILE,
      JSON.stringify({ tiles, frames: [], edges: [], updatedAt: "2026-11-01T00:00:00.000Z" })
    );
    expect(migrateBoardMulti(vault.root).exitCode).toBe(0);
    expect(JSON.parse(vault.read(FILE)!)).toEqual({
      title: "Tablica",
      tiles,
      frames: [],
      edges: [],
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    });
  });

  it("uses the current time when updatedAt is missing", () => {
    vault.write(FILE, JSON.stringify({ tiles: [], frames: [], edges: [] }));
    migrateBoardMulti(vault.root);
    expect(JSON.parse(vault.read(FILE)!).createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("a second run changes nothing", () => {
    vault.write(
      FILE,
      JSON.stringify({ tiles, frames: [], edges: [], updatedAt: "2026-11-01T00:00:00.000Z" })
    );
    migrateBoardMulti(vault.root);
    const after = vault.read(FILE);
    const second = migrateBoardMulti(vault.root);
    expect(second).toEqual({ exitCode: 0, message: expect.stringContaining("już zmigrowany") });
    expect(vault.read(FILE)).toBe(after);
  });

  it("missing file: exit 0, nothing written", () => {
    expect(migrateBoardMulti(vault.root)).toEqual({
      exitCode: 0,
      message: expect.stringContaining("nic do zrobienia"),
    });
    expect(vault.read(FILE)).toBeNull();
  });

  it("corrupt JSON: exit 1, file untouched", () => {
    vault.write(FILE, "{");
    const result = migrateBoardMulti(vault.root);
    expect(result.exitCode).toBe(1);
    expect(result.message).toContain("Board/board.json");
    expect(vault.read(FILE)).toBe("{");
  });
});
```

- [ ] **Step 2:** `npx vitest run tests/unit/scripts/migrate-board-multi.test.ts` → FAIL.

- [ ] **Step 3: Implementacja.** `scripts/migrate-board-multi/run.ts`:

```ts
import fs from "node:fs";
import path from "node:path";

const REL = "Board/board.json";

export type MigrationResult = { exitCode: 0 | 1; message: string };

/** Jednorazowo dopisuje `title` i `createdAt` do `Board/board.json`; nazwa pliku zostaje (ciągła historia git). */
export function migrateBoardMulti(vaultRoot: string): MigrationResult {
  const abs = path.join(vaultRoot, REL);
  if (!fs.existsSync(abs)) return { exitCode: 0, message: `brak ${REL}, nic do zrobienia` };
  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(abs, "utf8"));
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed))
      throw new Error("oczekiwano obiektu JSON");
    data = parsed as Record<string, unknown>;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return { exitCode: 1, message: `Nie można odczytać pliku ${REL}: ${reason}` };
  }
  if (typeof data.title === "string" && data.title.trim()) {
    return { exitCode: 0, message: `${REL} już zmigrowany` };
  }
  const updatedAt = typeof data.updatedAt === "string" ? data.updatedAt : undefined;
  const createdAt = updatedAt ?? new Date().toISOString();
  const next = {
    title: "Tablica",
    tiles: data.tiles,
    frames: data.frames,
    edges: data.edges,
    createdAt,
    updatedAt: updatedAt ?? createdAt,
  };
  fs.writeFileSync(abs, JSON.stringify(next, null, 2) + "\n", "utf8");
  return { exitCode: 0, message: `${REL}: dopisano title „Tablica”` };
}
```

(Brak `updatedAt` w pliku: dopisujemy `updatedAt = createdAt`, żeby lista miała po czym sortować.)

`scripts/migrate-board-multi.ts`:

```ts
import { migrateBoardMulti } from "./migrate-board-multi/run";

const root = process.env.NEXUS_VAULT_PATH;
if (!root) {
  console.error("Ustaw NEXUS_VAULT_PATH (ścieżka do Vault/)");
  process.exitCode = 1;
} else {
  const { exitCode, message } = migrateBoardMulti(root);
  (exitCode === 0 ? console.log : console.error)(message);
  process.exitCode = exitCode;
}
```

Uruchamianie (dopiero po merge'u, za zgodą): `NEXUS_VAULT_PATH=~/projects/Brain_7224/NEXUS/Vault npx tsx scripts/migrate-board-multi.ts`.
Sprawdź, czy `tests/unit/scripts/scripts-executable.test.ts` wymaga czegoś od plików `.ts` w `scripts/` (dotąd pilnował `.sh`).

- [ ] **Step 4:** test → PASS. Commit `feat(tablica): skrypt migracji Board/board.json`.

### Task 5: Widok płótna per tablica

**Files:**

- Modify: `src/features/board/boardViewport.ts`, `src/features/board/BoardCanvas.tsx` (linie 174–192, 323)
- Test: `tests/unit/features/board/boardViewport.test.ts`, `tests/unit/features/board/BoardCanvas.test.tsx` (prop `boardId="board"` w 3 miejscach)

- [ ] **Step 1: Test (czerwony)** — w `boardViewport.test.ts` każde wywołanie dostaje `id` (`readViewport("a")`,
      `storeViewport("a", …)`), test „round-trips” sprawdza klucz `board-viewport:a`, a „corrupted” ustawia `board-viewport:a`. Dopisz:

```ts
it("keeps viewports apart per board", () => {
  storeViewport("a", { x: 1, y: 1, zoom: 1 });
  expect(readViewport("b")).toBeNull();
});

it("board 'board' falls back to the legacy key, other ids do not", () => {
  localStorage.setItem("board-viewport", JSON.stringify({ x: 5, y: 6, zoom: 0.5 }));
  expect(readViewport("board")).toEqual({ x: 5, y: 6, zoom: 0.5 });
  expect(readViewport("other")).toBeNull();
  storeViewport("board", { x: 9, y: 9, zoom: 1 });
  expect(readViewport("board")).toEqual({ x: 9, y: 9, zoom: 1 });
});
```

- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** `boardViewport.ts`:

```ts
const LEGACY_KEY = "board-viewport";
const keyOf = (id: string): string => `${LEGACY_KEY}:${id}`;

function parse(raw: string | null): BoardViewport | null {
  if (!raw) return null;
  const parsed = JSON.parse(raw) as BoardViewport;
  if (![parsed.x, parsed.y, parsed.zoom].every((value) => Number.isFinite(value))) return null;
  return parsed;
}

/** Tablica `board` (sprzed wielu tablic) czyta stary klucz, póki nie zapisze nowego, żeby widok się nie przesunął. */
export function readViewport(id: string): BoardViewport | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(keyOf(id));
    if (raw === null && id === "board") return parse(localStorage.getItem(LEGACY_KEY));
    return parse(raw);
  } catch {
    return null;
  }
}

export function storeViewport(id: string, viewport: BoardViewport): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(keyOf(id), JSON.stringify(viewport));
  } catch {
    // zapis widoku jest dodatkiem; brak miejsca lub zablokowany localStorage nie może psuć tablicy
  }
}
```

`BoardCanvas.tsx`: do propsów `CanvasInner` dopisz `boardId: string;`, `readViewport(boardId)` (l. 192) i
`storeViewport(boardId, viewport)` (l. 323). W `BoardCanvas.test.tsx` dodaj `boardId="board"` do trzech `<BoardCanvas`.

- [ ] **Step 4:** `npx vitest run tests/unit/features/board/boardViewport.test.ts tests/unit/features/board/BoardCanvas.test.tsx` → PASS.

### Task 6: Eksport z tytułem tablicy

**Files:** Modify `src/features/board/boardExport.ts:180-182`; Test `tests/unit/features/board/boardExport.test.ts:141+`

- [ ] **Step 1: Test (czerwony)** — zastąp `describe("exportFileName")`:

```ts
describe("exportFileName", () => {
  const date = new Date(2026, 10, 26, 23, 30);
  it("builds the name from the board title and the local date", () => {
    expect(exportFileName("Plan n8n / v2", date, "tablica")).toBe("plan-n8n-v2-2026-11-26.html");
  });
  it("keeps Polish letters", () => {
    expect(exportFileName("Zażółć", date, "tablica")).toBe("zażółć-2026-11-26.html");
  });
  it("falls back to the prefix when the title has no letters or digits", () => {
    expect(exportFileName("///", date, "tablica")).toBe("tablica-2026-11-26.html");
  });
});
```

`boardToHtml` się nie zmienia: tytuł tablicy przychodzi w `labels.title` (BoardTab, Task 9).

- [ ] **Step 2:** FAIL. **Step 3:**

```ts
export function exportFileName(title: string, date: Date, fallback: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || fallback}-${localDate(date)}.html`;
}
```

- [ ] **Step 4:** PASS. Commit Task 4–6 osobno lub razem: `feat(tablica): widok i eksport per tablica`.

### Task 7: Teksty i18n i okno nazwy

**Files:** Modify `src/i18n/locales/pl/planning.ts`, `src/i18n/locales/en/planning.ts`, `src/features/board/FrameNameDialog.tsx`

- [ ] **Step 1:** Dopisz po `boardDialogChipTile` (oba pliki; test parytetu kluczy pilnuje zgodności):

| Klucz                   | pl                                                           | en                                                              |
| ----------------------- | ------------------------------------------------------------ | --------------------------------------------------------------- |
| `boardDialogChipBoard`  | `Tablica`                                                    | `Board`                                                         |
| `boardSwitcherAria`     | `Wybierz tablicę`                                            | `Choose a board`                                                |
| `boardNewBoard`         | `+ Nowa tablica`                                             | `+ New board`                                                   |
| `boardRenameBoard`      | `Zmień nazwę`                                                | `Rename`                                                        |
| `boardDeleteBoard`      | `Usuń tablicę`                                               | `Delete board`                                                  |
| `boardNameNewTitle`     | `Nowa tablica`                                               | `New board`                                                     |
| `boardNameRenameTitle`  | `Nazwa tablicy`                                              | `Board name`                                                    |
| `boardCreate`           | `Utwórz`                                                     | `Create`                                                        |
| `boardDeleteBoardTitle` | `Usunąć tablicę?`                                            | `Delete the board?`                                             |
| `boardDeleteBoardLine`  | `Tablica „{{title}}” zniknie razem z kafelkami ({{count}}).` | `Board "{{title}}" will be removed with its tiles ({{count}}).` |
| `boardEmpty`            | `Nie masz jeszcze żadnej tablicy.`                           | `You have no boards yet.`                                       |
| `boardCreateFirst`      | `Utwórz tablicę`                                             | `Create a board`                                                |

Cudzysłowy w pl: „ (U+201E) i ” (U+201D), jak w istniejących kluczach.

- [ ] **Step 2:** `FrameNameDialog`: nowy opcjonalny prop `chip?: string`; w JSX `{chip ?? t("planning:boardDialogChipFrame")}`.
- [ ] **Step 3:** `npx vitest run tests/unit/i18n tests/unit/features/board/BoardDialogs.test.tsx` → PASS.

### Task 8: `BoardSwitcher` i pamięć ostatniej tablicy

**Files:**

- Create: `src/features/board/BoardSwitcher.tsx`, `src/features/board/boardActive.ts`
- Modify: `src/features/board/board.css` (dopisać na końcu)
- Test: `tests/unit/features/board/BoardSwitcher.test.tsx`, `tests/unit/features/board/boardActive.test.ts`

- [ ] **Step 1: Testy (czerwone).** `boardActive.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { readActiveBoardId, storeActiveBoardId } from "@/src/features/board/boardActive";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("boardActive", () => {
  it("round-trips the id under board-active-id", () => {
    expect(readActiveBoardId()).toBeNull();
    storeActiveBoardId("b1");
    expect(localStorage.getItem("board-active-id")).toBe("b1");
    expect(readActiveBoardId()).toBe("b1");
  });
  it("survives a blocked localStorage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(readActiveBoardId()).toBeNull();
  });
});
```

`BoardSwitcher.test.tsx`:

```tsx
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardSwitcher } from "@/src/features/board/BoardSwitcher";

afterEach(() => cleanup());

const boards = [
  { id: "a", title: "Alfa", updatedAt: "2" },
  { id: "b", title: "Beta", updatedAt: "1" },
];

function setup() {
  const handlers = { onSelect: vi.fn(), onCreate: vi.fn(), onRename: vi.fn(), onDelete: vi.fn() };
  render(<BoardSwitcher boards={boards} activeId="b" {...handlers} />);
  return handlers;
}

describe("BoardSwitcher", () => {
  it("shows the active title and lists boards with the active one checked", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: /Beta/ }));
    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((item) => item.textContent)).toEqual(["Alfa", "Beta"]);
    expect(items[1]).toHaveAttribute("aria-checked", "true");
    expect(items[0]).toHaveAttribute("aria-checked", "false");
  });

  it("selects another board and closes", async () => {
    const user = userEvent.setup();
    const handlers = setup();
    await user.click(screen.getByRole("button", { name: /Beta/ }));
    await user.click(screen.getByRole("menuitemradio", { name: "Alfa" }));
    expect(handlers.onSelect).toHaveBeenCalledWith("a");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("calls create, rename and delete", async () => {
    const user = userEvent.setup();
    const handlers = setup();
    for (const [name, handler] of [
      ["+ Nowa tablica", handlers.onCreate],
      ["Zmień nazwę", handlers.onRename],
      ["Usuń tablicę", handlers.onDelete],
    ] as const) {
      await user.click(screen.getByRole("button", { name: /Beta/ }));
      await user.click(screen.getByRole("menuitem", { name }));
      expect(handler).toHaveBeenCalledTimes(1);
    }
  });

  it("closes on Escape", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: /Beta/ }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Implementacja.** `boardActive.ts`:

```ts
const KEY = "board-active-id";

export function readActiveBoardId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function storeActiveBoardId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // pamięć ostatniej tablicy jest dodatkiem
  }
}
```

`BoardSwitcher.tsx`:

```tsx
"use client";

import React, { useEffect, useRef, useState } from "react";
import { useT } from "@/src/i18n/useT";
import type { BoardSummaryDto } from "@/contexts/bc_board/schemas";

export function BoardSwitcher({
  boards,
  activeId,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: {
  boards: BoardSummaryDto[];
  activeId: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const active = boards.find((board) => board.id === activeId);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [open]);

  function run(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <div
      ref={rootRef}
      className="plo-switcher"
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        className="plo-switcher__toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${active?.title ?? ""} · ${t("planning:boardSwitcherAria")}`}
        onClick={() => setOpen((value) => !value)}
      >
        {active?.title ?? ""} <span aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div role="menu" className="panel plo-switcher__menu">
          {boards.map((board) => (
            <button
              key={board.id}
              type="button"
              role="menuitemradio"
              aria-checked={board.id === activeId}
              className={`plo-switcher__item ${board.id === activeId ? "plo-switcher__item--active" : ""}`}
              onClick={() => run(() => onSelect(board.id))}
            >
              {board.title}
            </button>
          ))}
          <hr className="plo-switcher__sep" />
          <button
            type="button"
            role="menuitem"
            className="plo-switcher__item"
            onClick={() => run(onCreate)}
          >
            {t("planning:boardNewBoard")}
          </button>
          <button
            type="button"
            role="menuitem"
            className="plo-switcher__item"
            onClick={() => run(onRename)}
          >
            {t("planning:boardRenameBoard")}
          </button>
          <button
            type="button"
            role="menuitem"
            className="plo-switcher__item plo-switcher__item--danger"
            onClick={() => run(onDelete)}
          >
            {t("planning:boardDeleteBoard")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
```

`board.css` (na końcu; kolory ze zmiennych już używanych w pliku — sprawdź nazwy w `board.css` i podmień):

```css
.plo-switcher {
  position: relative;
  display: inline-block;
}
.plo-switcher__toggle {
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  padding: 0;
  cursor: pointer;
}
.plo-switcher__menu {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 20;
  min-width: 220px;
  max-height: 60vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  padding: 4px;
  font-size: 14px;
  font-weight: 400;
}
.plo-switcher__item {
  text-align: left;
  background: none;
  border: 0;
  border-radius: 6px;
  padding: 6px 10px;
  color: inherit;
  cursor: pointer;
}
.plo-switcher__item:hover,
.plo-switcher__item:focus-visible {
  background: var(--surface-2, rgba(127, 127, 127, 0.12));
}
.plo-switcher__item--active {
  font-weight: 700;
}
.plo-switcher__item--danger {
  color: var(--danger, #c0392b);
}
.plo-switcher__sep {
  border: 0;
  border-top: 1px solid var(--border, rgba(127, 127, 127, 0.25));
  margin: 4px 0;
}
```

- [ ] **Step 4:** `npx vitest run tests/unit/features/board/BoardSwitcher.test.tsx tests/unit/features/board/boardActive.test.ts` → PASS.
- [ ] **Step 5:** commit Task 7–8 `feat(tablica): menu przełączania tablic`.

### Task 9: `BoardTab` z wieloma tablicami

**Files:** Modify `src/features/board/BoardTab.tsx` (przepisany); Test `tests/unit/features/board/BoardTab.test.tsx` (przepisany)

- [ ] **Step 1: Testy (czerwone).** Atrapa `BoardCanvas` jak dziś, ale renderuje też `data-board={props.boardId}`.
      Fetch przez router atrapy (zamiast `mockResolvedValueOnce`):

```tsx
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
```

Teksty liczników (`/0 kafel/`, `/1 kafel/`) dopasuj do `boardStatsFormat` w `planning.ts` (sprawdź jednym `grep`).
Jeśli `Blob.text()` nie istnieje w jsdom, zastąp ostatnią asercję odczytem przez `FileReader` albo sprawdź tylko nazwę.

- [ ] **Step 2:** `npx vitest run tests/unit/features/board/BoardTab.test.tsx` → FAIL.

- [ ] **Step 3: Implementacja** — `BoardTab.tsx` (cały; interfejs `BoardTabLabels` bez zmian):

```tsx
"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/src/i18n/useT";
import type { BoardDocDto, BoardDto as Board, BoardSummaryDto } from "@/contexts/bc_board/schemas";
import { updateTileText } from "@/src/features/board/boardActions";
import { BoardCanvas, type BoardCanvasLabels } from "@/src/features/board/BoardCanvas";
import { BoardList } from "@/src/features/board/BoardList";
import { BoardSwitcher } from "@/src/features/board/BoardSwitcher";
import { ConfirmDeleteDialog } from "@/src/features/board/ConfirmDeleteDialog";
import { FrameNameDialog } from "@/src/features/board/FrameNameDialog";
import { readActiveBoardId, storeActiveBoardId } from "@/src/features/board/boardActive";
import { boardToHtml, downloadBoardHtml, exportFileName } from "@/src/features/board/boardExport";
import { currentLang } from "@/src/i18n";
import { TileDialog } from "@/src/features/board/TileDialog";
import "./board.css";

export interface BoardTabLabels {
  canvas: string;
  list: string;
  saveFailed: string;
  loadFailed: string;
  retry: string;
  outside: string;
  tileTitle: string;
  tileNote: string;
  close: string;
}

const JSON_HEADERS = { "content-type": "application/json" };

function sortSummaries(boards: BoardSummaryDto[]): BoardSummaryDto[] {
  return [...boards].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function summaryOf(doc: BoardDocDto): BoardSummaryDto {
  return { id: doc.id, title: doc.title, updatedAt: doc.updatedAt };
}

export function BoardTab({
  apiFetch,
  labels,
  canvasLabels,
}: {
  apiFetch: (url: string, options?: RequestInit) => Promise<Response>;
  labels: BoardTabLabels;
  canvasLabels: BoardCanvasLabels;
}) {
  const t = useT();
  const [boards, setBoards] = useState<BoardSummaryDto[] | null>(null);
  const [board, setBoard] = useState<BoardDocDto | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [view, setView] = useState<"canvas" | "list">("canvas");
  const [openTileId, setOpenTileId] = useState<string | null>(null);
  const [canvasDialog, setCanvasDialog] = useState(false);
  const [naming, setNaming] = useState<"create" | "rename" | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  /** Tablica na ekranie; odpowiedzi dla innej tablicy (spóźnione po przełączeniu) nie trafiają do stanu. */
  const activeIdRef = useRef<string | null>(null);

  const upsertSummary = useCallback((doc: BoardDocDto) => {
    setBoards((prev) =>
      sortSummaries([summaryOf(doc), ...(prev ?? []).filter((b) => b.id !== doc.id)])
    );
  }, []);

  const show = useCallback((doc: BoardDocDto | null) => {
    activeIdRef.current = doc?.id ?? null;
    if (doc) storeActiveBoardId(doc.id);
    setBoard(doc);
    setOpenTileId(null);
    setCanvasDialog(false);
    setSaveError(false);
  }, []);

  const open = useCallback(
    async (id: string) => {
      activeIdRef.current = id;
      setLoadError(false);
      const response = await apiFetch(`/api/boards/${encodeURIComponent(id)}`);
      if (activeIdRef.current !== id) return;
      if (!response.ok) {
        setLoadError(true);
        return;
      }
      show((await response.json()) as BoardDocDto);
    },
    [apiFetch, show]
  );

  const load = useCallback(async () => {
    setLoadError(false);
    const response = await apiFetch("/api/boards");
    if (!response.ok) {
      setLoadError(true);
      return;
    }
    const list = (await response.json()) as BoardSummaryDto[];
    setBoards(list);
    const remembered = readActiveBoardId();
    const target = list.find((b) => b.id === remembered) ?? list[0];
    if (target) await open(target.id);
    else show(null);
  }, [apiFetch, open, show]);

  useEffect(() => {
    void load();
  }, [load]);

  async function persist(next: Board) {
    if (!board) return;
    const id = board.id;
    setBoard({ ...board, ...next });
    const response = await apiFetch(`/api/boards/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ tiles: next.tiles, frames: next.frames, edges: next.edges }),
    });
    if (activeIdRef.current !== id) return;
    if (!response.ok) {
      setSaveError(true);
      return;
    }
    const saved = (await response.json()) as BoardDocDto;
    if (activeIdRef.current !== id) return;
    upsertSummary(saved);
    setBoard(saved);
    setSaveError(false);
  }

  async function submitName(title: string) {
    const mode = naming;
    setNaming(null);
    const renaming = mode === "rename" && board;
    const response = await apiFetch(
      renaming ? `/api/boards/${encodeURIComponent(board.id)}` : "/api/boards",
      {
        method: renaming ? "PATCH" : "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ title }),
      }
    );
    if (!response.ok) {
      setSaveError(true);
      return;
    }
    const doc = (await response.json()) as BoardDocDto;
    upsertSummary(doc);
    if (renaming) {
      if (activeIdRef.current === doc.id)
        setBoard((prev) => (prev ? { ...prev, title: doc.title } : prev));
    } else {
      show(doc);
    }
  }

  async function removeBoard() {
    setConfirmingDelete(false);
    if (!board) return;
    const id = board.id;
    const response = await apiFetch(`/api/boards/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!response.ok) {
      setSaveError(true);
      return;
    }
    const rest = (boards ?? []).filter((b) => b.id !== id);
    setBoards(rest);
    if (rest[0]) await open(rest[0].id);
    else show(null);
  }

  const openTile = board?.tiles.find((tile) => tile.id === openTileId) ?? null;

  function downloadHtml() {
    if (!board) return;
    const now = new Date();
    const html = boardToHtml(
      board,
      {
        lang: currentLang(),
        title: board.title,
        exportedAt: t("planning:boardExportedAt"),
        next: t("planning:boardExportNext"),
        outside: labels.outside,
      },
      now
    );
    downloadBoardHtml(html, exportFileName(board.title, now, t("planning:boardExportFilePrefix")));
  }

  const nameDialog = naming ? (
    <FrameNameDialog
      title={t(
        naming === "create" ? "planning:boardNameNewTitle" : "planning:boardNameRenameTitle"
      )}
      initialTitle={naming === "rename" ? (board?.title ?? "") : ""}
      chip={t("planning:boardDialogChipBoard")}
      submitLabel={t(naming === "create" ? "planning:boardCreate" : "planning:boardSave")}
      cancelLabel={t("planning:boardCancel")}
      onSubmit={(title) => void submitName(title)}
      onCancel={() => setNaming(null)}
    />
  ) : null;

  if (loadError || boards === null || (boards.length > 0 && board === null)) {
    return (
      <div className="plo" data-card="plotno">
        <div className="plo-state-wrap">
          {loadError ? (
            <>
              <p className="plo-state plo-state--error">{labels.loadFailed}</p>
              <button type="button" className="btn plo-btn" onClick={() => void load()}>
                {labels.retry}
              </button>
            </>
          ) : (
            <p className="plo-state">{t("planning:boardLoading")}</p>
          )}
        </div>
      </div>
    );
  }

  if (board === null) {
    return (
      <div className="plo" data-card="plotno">
        <div className="plo-state-wrap">
          <p className="plo-state">{t("planning:boardEmpty")}</p>
          <button
            type="button"
            className="btn btn--primary plo-btn plo-btn--primary"
            onClick={() => setNaming("create")}
          >
            {t("planning:boardCreateFirst")}
          </button>
        </div>
        {nameDialog}
      </div>
    );
  }

  const tilesNoun = t("planning:boardCountTile", { count: board.tiles.length });
  const framesNoun = t("planning:boardCountFrame", { count: board.frames.length });
  const edgesNoun = t("planning:boardCountEdge", { count: board.edges.length });
  const subText = t("planning:boardStatsFormat", {
    tiles: board.tiles.length,
    tilesNoun,
    frames: board.frames.length,
    framesNoun,
    edges: board.edges.length,
    edgesNoun,
  });

  return (
    <div className="plo" data-card="plotno">
      <header className="view-head plo-head">
        <div>
          <p className="view-head__eyebrow plo-eyebrow">{t("planning:boardEyebrow")}</p>
          <h1 className="view-head__title plo-title">
            <BoardSwitcher
              boards={boards}
              activeId={board.id}
              onSelect={(id) => {
                if (id !== board.id) void open(id);
              }}
              onCreate={() => setNaming("create")}
              onRename={() => setNaming("rename")}
              onDelete={() => setConfirmingDelete(true)}
            />
          </h1>
          <p className="view-head__sub plo-sub">{subText}</p>
        </div>
        <div className="view-head__actions plo-head__actions">
          {/* przycisk „Pobierz HTML” i przełącznik płótno/lista bez zmian względem obecnego pliku (l. 133–158) */}
        </div>
      </header>

      {saveError ? (
        <div className="plo-alert" role="alert">
          {labels.saveFailed}
        </div>
      ) : null}

      <div className="plo-main">
        {view === "canvas" ? (
          <BoardCanvas
            key={board.id}
            boardId={board.id}
            board={board}
            labels={canvasLabels}
            dialogOpen={Boolean(openTile) || canvasDialog || naming !== null || confirmingDelete}
            onChange={(next) => void persist(next)}
            onDialogOpenChange={setCanvasDialog}
            onTileAdded={setOpenTileId}
            onOpenTile={setOpenTileId}
          />
        ) : (
          <BoardList board={board} outsideLabel={labels.outside} onOpen={setOpenTileId} />
        )}
      </div>

      {openTile ? (
        <TileDialog
          tile={openTile}
          titleLabel={labels.tileTitle}
          noteLabel={labels.tileNote}
          closeLabel={labels.close}
          onSave={(patch) => {
            const next = updateTileText(board, openTile.id, patch.title, patch.note, patch.label);
            setOpenTileId(null);
            if (next) void persist(next);
          }}
        />
      ) : null}

      {nameDialog}

      {confirmingDelete ? (
        <ConfirmDeleteDialog
          title={t("planning:boardDeleteBoardTitle")}
          lines={[
            t("planning:boardDeleteBoardLine", { title: board.title, count: board.tiles.length }),
          ]}
          confirmLabel={t("planning:boardDelete")}
          cancelLabel={t("planning:boardCancel")}
          onConfirm={() => void removeBoard()}
          onCancel={() => setConfirmingDelete(false)}
        />
      ) : null}
    </div>
  );
}
```

Uwagi do implementacji:

- W bloku akcji nagłówka przenieś bez zmian obecny przycisk „Pobierz HTML” (z `disabled` jak dziś) i `.plo-tabs`.
- `boardHeading` w `planning.ts` przestaje być używany: usuń go z obu plików, jeśli `grep` nie znajdzie innych użyć.
- `EMPTY_BOARD` w `schemas.ts`: usuń, jeśli po tym tasku nikt go nie importuje.
- `updateTileText(board, …)` przyjmuje `BoardDto`; `BoardDocDto` ma te pola, więc typ pasuje. Wynik (`Board`) idzie do
  `persist`, które dokleja metadane z bieżącej tablicy.
- Przy `submitName` w trybie rename klik „Zapisz” to `boardSave` („Zapisz”), co pokrywa test „renames the board”.

- [ ] **Step 4:** `npx vitest run tests/unit/features/board` → PASS.
- [ ] **Step 5:** commit `feat(tablica): przełączanie wielu tablic w karcie`.

### Task 10: Dokumentacja

**Files:** `docs/nexus-vault-formaty-yaml.md` (sekcja „Tablica”), `docs/mockups/karty/STAN-W-KODZIE.md`

- [ ] **Step 1:** W sekcji „Tablica”: plik `Board/<id>.json` (id = nazwa pliku, `[A-Za-z0-9_-]{1,64}`), pola `title`
      (1–100 znaków, wymagane), `tiles`, `frames`, `edges`, `createdAt`, `updatedAt`; plik bez `title` lub z błędnym JSON
      pomijany na liście; brak plików = brak tablic; agent dodaje tablicę przez `POST /api/boards` `{ title }`; migracja
      `scripts/migrate-board-multi.ts` dla starego `board.json`.
- [ ] **Step 2:** `STAN-W-KODZIE.md`: ścieżka `Vault/Board/board.json` → `Vault/Board/<id>.json`, trasy `/api/boards`.
- [ ] **Step 3:** commit `docs(tablica): format wielu tablic`.

### Task 11: Sprawdzenie końcowe

- [ ] `npx tsc --noEmit`, `npx vitest run`, `npm run lint` (przez `cursor`, `--tier light`) → zielone.
- [ ] `grep -rn "api/board\b\|/api/board\"" src app contexts` → brak trafień.
- [ ] Review diffa `git diff main...HEAD` przez `agy` (zakres: wyścigi w `BoardTab`, 404 w repo, ścieżki z `id`, BEZP nie dotyczy — brak LLM).
- [ ] Po merge'u, za zgodą użytkownika: migracja na prawdziwym vaulcie (`NEXUS_VAULT_PATH=… npx tsx scripts/migrate-board-multi.ts`),
      commit vaulta zgodnie z regułą NEXUS, potem otwarcie karty.
