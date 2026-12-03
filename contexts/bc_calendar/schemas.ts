import { z } from "zod";
import { looseObject } from "@/lib/schema/looseObject";
import type { CalendarEntry } from "./models";

/** Typ z żądania HTTP: `meeting` i `visit` zostają, wszystko inne to `work` (warstwa plikowa ma własną kopię w `models.ts`: `schemas` nie importuje kodu z `models`, reguła 3). */
export function normalizeEventType(value: unknown): "work" | "meeting" | "visit" {
  return value === "meeting" || value === "visit" ? value : "work";
}

// ── wejście (zod) ──────────────────────────────────────────────────────────────

export const CreateCalendarEventBodySchema = looseObject({
  date: z.unknown().optional(),
  start_minutes: z.unknown().optional(),
  duration_minutes: z.unknown().optional(),
  title: z.unknown().optional(),
  tags: z.unknown().optional(),
  color: z.unknown().optional(),
  type: z.unknown().optional(),
  link: z.unknown().optional(),
  brief: z.unknown().optional(),
}).superRefine((body, ctx) => {
  const missingDuration = body.duration_minutes === undefined || body.duration_minutes === null;
  if (!body.date || missingDuration) {
    ctx.addIssue("date and duration_minutes required");
  }
});

export const UpdateCalendarEventBodySchema = looseObject({
  date: z.unknown().optional(),
  start_minutes: z.unknown().optional(),
  duration_minutes: z.unknown().optional(),
  title: z.unknown().optional(),
  tags: z.unknown().optional(),
  color: z.unknown().optional(),
  type: z.unknown().optional(),
  link: z.unknown().optional(),
  brief: z.unknown().optional(),
});

// ── wyjście (DTO) ──────────────────────────────────────────────────────────────

export type CalendarEventDto = {
  id: string;
  date: string;
  start_minutes: number;
  duration_minutes: number;
  title: string;
  tags: string[];
  color: string;
  type: "work" | "meeting" | "visit" | "task_deadline" | "reminder";
  link?: string;
  brief?: string;
  created_at?: string;
};

export function toCalendarEventDto(entry: CalendarEntry): CalendarEventDto {
  return {
    id: entry.id,
    date: entry.date,
    start_minutes: entry.start_minutes,
    duration_minutes: entry.duration_minutes,
    title: entry.title,
    tags: entry.tags,
    color: entry.color,
    type: entry.type,
    link: entry.link,
    brief: entry.brief,
    created_at: entry.created_at,
  };
}
