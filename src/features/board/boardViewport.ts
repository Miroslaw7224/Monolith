export interface BoardViewport {
  x: number;
  y: number;
  zoom: number;
}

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
