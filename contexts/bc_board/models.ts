export interface BoardTile {
  id: string;
  title: string;
  note: string;
  /** Mała linia nad tytułem (np. nazwa węzła n8n); brak klucza = brak etykiety. */
  label?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  frame: string | null;
}

export interface BoardFrame {
  id: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BoardEdge {
  id: string;
  source: string;
  target: string;
}

export interface Board {
  tiles: BoardTile[];
  frames: BoardFrame[];
  edges: BoardEdge[];
}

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
