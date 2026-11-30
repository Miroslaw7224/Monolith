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
