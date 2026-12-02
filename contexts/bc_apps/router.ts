import { NextResponse, type NextRequest } from "next/server";
import { handleServiceError } from "@/lib/http/apiError";
import { toAppDTO, toAppsResponseDTO } from "./schemas";
import * as services from "./services";

type RouteContext = { params: Promise<{ id: string }> };

export async function getApps(): Promise<NextResponse> {
  try {
    return NextResponse.json(toAppsResponseDTO(await services.listApps()));
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function postStartApp(
  _request: NextRequest,
  ctx: RouteContext
): Promise<NextResponse> {
  try {
    const { id } = await ctx.params;
    return NextResponse.json(toAppDTO(await services.startApp(id)));
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function postStopApp(_request: NextRequest, ctx: RouteContext): Promise<NextResponse> {
  try {
    const { id } = await ctx.params;
    return NextResponse.json(await services.stopApp(id));
  } catch (err) {
    return handleServiceError(err);
  }
}
