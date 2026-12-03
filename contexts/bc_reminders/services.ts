import { NotFoundError } from "@/lib/errors";
import type { DueReminder, Reminder, ReminderEvery } from "./models";
import * as repositories from "./repositories";

const DAY_MS = 86_400_000;

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split("-").map(Number);
  return [y, m - 1, d];
}

const ymd = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Data + odstęp; miesiące przycinają dzień do końca miesiąca (31.01 + 1m = 28/29.02). */
export function addEvery(date: string, every: ReminderEvery): string {
  const [y, m, d] = parts(date);
  if (every.unit === "m") {
    const lastDay = new Date(Date.UTC(y, m + every.n + 1, 0)).getUTCDate();
    return ymd(Date.UTC(y, m + every.n, Math.min(d, lastDay)));
  }
  const days = every.unit === "w" ? every.n * 7 : every.n;
  return ymd(Date.UTC(y, m, d) + days * DAY_MS);
}

const daysBetween = (from: string, to: string): number =>
  Math.round((Date.UTC(...parts(to)) - Date.UTC(...parts(from))) / DAY_MS);

export async function listReminders(): Promise<Reminder[]> {
  return repositories.readReminders();
}

/** Przypomnienia z terminem dziś lub wcześniej, najstarszy termin pierwszy. */
export async function dueReminders(today: string): Promise<DueReminder[]> {
  return repositories
    .readReminders()
    .filter((r) => r.next <= today)
    .sort((a, b) => a.next.localeCompare(b.next))
    .map((r) => ({ ...r, daysOverdue: daysBetween(r.next, today) }));
}

/** „Zrobione”: następny termin = dziś + odstęp. */
export async function markDone(id: string, today: string): Promise<Reminder> {
  const reminder = repositories.readReminders().find((r) => r.id === id);
  if (reminder === undefined) throw new NotFoundError(`Nie ma przypomnienia ${id}`);
  const next = addEvery(today, reminder.every);
  if (!(await repositories.setNext(id, next))) {
    throw new NotFoundError(`Nie ma przypomnienia ${id}`);
  }
  return { ...reminder, next };
}
