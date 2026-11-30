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
