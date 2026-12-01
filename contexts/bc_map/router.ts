import { NextRequest, NextResponse } from "next/server";
import { handleServiceError } from "@/lib/http/apiError";
import { MapNoteQuerySchema, toAgentsDto, toBrainBodyDto, toGraphDto, toNoteDto } from "./schemas";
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
