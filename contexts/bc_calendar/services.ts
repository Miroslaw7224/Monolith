import { DomainError } from "@/lib/errors";
import * as taskService from "@/contexts/bc_tasks/services";
import * as tagService from "@/contexts/bc_tags/services";
import * as reminderService from "@/contexts/bc_reminders/services";
import type { CalendarEntry, EventType } from "./models";
import * as repositories from "./repositories";

const DURATION_MULTIPLE_OF_15 = "duration_minutes must be a multiple of 15";

function assertDurationMultipleOf15(durationMinutes: number | null | undefined): void {
  if (durationMinutes !== undefined && durationMinutes !== null && durationMinutes % 15 !== 0) {
    throw new DomainError(DURATION_MULTIPLE_OF_15);
  }
}

const LINK_RE = /^https?:\/\/[^\s/$.?#][^\s]*$/i;
const MAX_LINK_LENGTH = 500;

/** Pusty = brak linku (usunięcie); poza tym tylko adres http(s) bez spacji. */
function normalizeLink(link: string | undefined): string | undefined {
  if (link === undefined) return undefined;
  const trimmed = link.trim();
  if (trimmed === "") return "";
  if (trimmed.length > MAX_LINK_LENGTH || !LINK_RE.test(trimmed)) {
    throw new DomainError("link must be an http(s) URL");
  }
  return trimmed;
}

const MAX_BRIEF_LENGTH = 1000;

/** Przycina; pusty = usunięcie briefu. */
function normalizeBrief(brief: string | undefined): string | undefined {
  if (brief === undefined) return undefined;
  const trimmed = brief.trim();
  if (trimmed.length > MAX_BRIEF_LENGTH) throw new DomainError("brief too long");
  return trimmed;
}

const TASK_DEADLINE_START_MINUTES = 23 * 60 + 30; // 23:30 — a fixed end-of-day slot
const TASK_DEADLINE_DURATION_MINUTES = 30;
const TASK_DEADLINE_COLOR = "#6B7280";

function taskDueDateInRange(
  dueDate: string,
  options?: { startDate?: string; endDate?: string }
): boolean {
  if (options?.startDate && options?.endDate) {
    return dueDate >= options.startDate && dueDate <= options.endDate;
  }
  if (options?.startDate) return dueDate >= options.startDate;
  if (options?.endDate) return dueDate <= options.endDate;
  return true;
}

const REMINDER_COLOR = "#eab308";
const REMINDER_START_MINUTES = 17 * 60; // 17:00, wybór użytkownika
const REMINDER_DURATION_MINUTES = 30;

/** Przypomnienia cykliczne w dniu `next`; błąd odczytu ich pliku nie psuje kalendarza. */
async function reminderEntries(options?: {
  startDate?: string;
  endDate?: string;
}): Promise<CalendarEntry[]> {
  let reminders: Awaited<ReturnType<typeof reminderService.listReminders>>;
  try {
    reminders = await reminderService.listReminders();
  } catch {
    return [];
  }
  return reminders
    .filter((r) => taskDueDateInRange(r.next, options))
    .map((r) => ({
      id: `reminder:${r.id}`,
      date: r.next,
      start_minutes: REMINDER_START_MINUTES,
      duration_minutes: REMINDER_DURATION_MINUTES,
      title: r.name,
      tags: [] as string[],
      color: REMINDER_COLOR,
      type: "reminder" as const,
    }));
}

export async function getCalendarEvents(options?: {
  startDate?: string;
  endDate?: string;
}): Promise<CalendarEntry[]> {
  const events = await repositories.getCalendarEvents(options);
  const tasks = await taskService.getTasks();
  const deadlineEvents: CalendarEntry[] = tasks
    .filter((task) => task.due_date && task.status !== "done" && task.status !== "deferred")
    .filter((task) => taskDueDateInRange(task.due_date!, options))
    .map((task) => ({
      id: `task:${task.id}`,
      date: task.due_date!,
      start_minutes: TASK_DEADLINE_START_MINUTES,
      duration_minutes: TASK_DEADLINE_DURATION_MINUTES,
      title: task.title,
      tags: [] as string[],
      color: TASK_DEADLINE_COLOR,
      type: "task_deadline" as const,
    }));
  return [...events, ...deadlineEvents, ...(await reminderEntries(options))].sort(
    (a, b) => a.date.localeCompare(b.date) || a.start_minutes - b.start_minutes
  );
}

export async function createCalendarEvent(data: {
  date: string;
  start_minutes: number;
  duration_minutes: number;
  title: string;
  tags: string[];
  color: string;
  type?: EventType;
  link?: string;
  brief?: string;
}) {
  assertDurationMultipleOf15(data.duration_minutes);
  return repositories.createCalendarEvent({
    ...data,
    tags: await tagService.resolveTags(data.tags),
    link: normalizeLink(data.link),
    brief: normalizeBrief(data.brief),
  });
}

export async function updateCalendarEvent(
  id: string,
  data: Partial<{
    date: string;
    start_minutes: number;
    duration_minutes: number;
    title: string;
    tags: string[];
    color: string;
    type: EventType;
    link: string;
    brief: string;
  }>
) {
  assertDurationMultipleOf15(data.duration_minutes);
  return repositories.updateCalendarEvent(id, {
    ...data,
    ...(data.tags !== undefined && { tags: await tagService.resolveTags(data.tags) }),
    link: normalizeLink(data.link),
    brief: normalizeBrief(data.brief),
  });
}

export async function deleteCalendarEvent(id: string) {
  return repositories.deleteCalendarEvent(id);
}
