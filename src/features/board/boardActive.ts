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
