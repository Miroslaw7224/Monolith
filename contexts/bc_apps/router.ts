import { NextResponse } from "next/server";
import { handleServiceError } from "@/lib/http/apiError";
import { toAppsResponseDTO } from "./schemas";
import * as services from "./services";

export async function getApps(): Promise<NextResponse> {
  try {
    return NextResponse.json(toAppsResponseDTO(await services.listApps()));
  } catch (err) {
    return handleServiceError(err);
  }
}
