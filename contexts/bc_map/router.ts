import { NextRequest, NextResponse } from "next/server";
import { handleServiceError } from "@/lib/http/apiError";
import {
  MapNoteQuerySchema,
  MapRoutinesQuerySchema,
  MapSkillsUsageQuerySchema,
  toRoutinesDto,
  toAgentsDto,
  toBrainBodyDto,
  toGraphDto,
  toNoteDto,
  toSkillsUsageDto,
} from "./schemas";
import * as services from "./services";

export async function getMapGraph(): Promise<NextResponse> {
  try {
    return NextResponse.json(toGraphDto(await services.getGraph()));
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function getMapAgents(): Promise<NextResponse> {
  try {
    return NextResponse.json(toAgentsDto(services.getAgents()));
  } catch (err) {
    return handleServiceError(err);
  }
}

/** `GET /api/map/note?id=`: fragment notatki dla panelu nowej mapy (tylko notatki z białej listy mapy). */
export async function getMapNote(request: NextRequest): Promise<NextResponse> {
  const query = MapNoteQuerySchema.safeParse({ id: request.nextUrl.searchParams.get("id") ?? "" });
  if (query.success === false) {
    return NextResponse.json({ error: "Brak id notatki" }, { status: 400 });
  }
  try {
    return NextResponse.json(toNoteDto(services.getNotePreview(query.data.id)));
  } catch (err) {
    return handleServiceError(err);
  }
}

/** `GET /api/map/brain`: treść globalnego `CLAUDE.md` (mózg) dla panelu; brak pliku → 404 bez ścieżki. */
export async function getMapBrain(): Promise<NextResponse> {
  try {
    return NextResponse.json(toBrainBodyDto(services.getBrainBody()));
  } catch (err) {
    return handleServiceError(err);
  }
}

/** `GET /api/map/skills-usage?days=7|30&refresh=1`: użycie skilli i tokeny z logów Claude Code (tylko odczyt). */
export async function getMapSkillsUsage(request: NextRequest): Promise<NextResponse> {
  const params = request.nextUrl.searchParams;
  const query = MapSkillsUsageQuerySchema.safeParse({
    days: params.get("days") ?? undefined,
    refresh: params.get("refresh") ?? undefined,
  });
  if (query.success === false) {
    return NextResponse.json({ error: "Nieprawidłowe okno (7 albo 30 dni)" }, { status: 400 });
  }
  try {
    return NextResponse.json(
      toSkillsUsageDto(
        await services.getSkillsUsage(query.data.days, { refresh: query.data.refresh })
      )
    );
  } catch (err) {
    return handleServiceError(err);
  }
}

/** `GET /api/map/routines?refresh=1`: przypomnienia, „Szlify skilli” i rejestr rutyn z tokenami na tydzień (tylko odczyt). */
export async function getMapRoutines(request: NextRequest): Promise<NextResponse> {
  const query = MapRoutinesQuerySchema.safeParse({
    refresh: request.nextUrl.searchParams.get("refresh") ?? undefined,
  });
  if (query.success === false) {
    return NextResponse.json({ error: "Nieprawidłowe zapytanie" }, { status: 400 });
  }
  try {
    return NextResponse.json(
      toRoutinesDto(await services.getRoutines({ refresh: query.data.refresh }))
    );
  } catch (err) {
    return handleServiceError(err);
  }
}
