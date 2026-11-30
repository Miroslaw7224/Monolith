import { NextRequest, NextResponse } from "next/server";
import { DomainError } from "@/lib/errors";
import { handleServiceError } from "@/lib/http/apiError";
import { parseBody } from "@/lib/http/parseBody";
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
/** Plik tablicy z serwisu (router nie importuje `models`, reguła 3). */
type StoredBoard = NonNullable<Awaited<ReturnType<typeof services.getBoard>>>;

/** Zawartość pliku walidujemy przy każdym odczycie; z metadanych do DTO idą tylko `id`, `title`, `updatedAt`. */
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
