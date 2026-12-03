import { NextResponse, type NextRequest } from "next/server";
import { handleServiceError } from "@/lib/http/apiError";
import { formatYmd } from "@/lib/dateRef";
import { reminderIdSchema, toReminderDTO, toRemindersResponseDTO } from "./schemas";
import * as services from "./services";

type RouteContext = { params: Promise<{ id: string }> };

export async function getReminders(): Promise<NextResponse> {
  try {
    const due = await services.dueReminders(formatYmd(new Date()));
    return NextResponse.json(toRemindersResponseDTO(due));
  } catch (err) {
    return handleServiceError(err);
  }
}

export async function postReminderDone(
  _request: NextRequest,
  ctx: RouteContext
): Promise<NextResponse> {
  try {
    const id = reminderIdSchema.parse((await ctx.params).id);
    const reminder = await services.markDone(id, formatYmd(new Date()));
    return NextResponse.json(toReminderDTO({ ...reminder, daysOverdue: 0 }));
  } catch (err) {
    return handleServiceError(err);
  }
}
