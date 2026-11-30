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
    const changed: StoredBoard = { ...change(parseStored(id, current)), updatedAt: nowIso() };
    next = changed;
    return serialize(changed);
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
