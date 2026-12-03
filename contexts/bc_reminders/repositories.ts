import { readList, updateList } from "@/lib/nexus/yaml-store";
import { optStr, str } from "@/lib/nexus/record-helpers";
import type { YamlRecord } from "@/lib/nexus/yaml-lists";
import type { Reminder, ReminderEvery } from "./models";

const FILE = "Reminders/reminders.yaml";
const KEY = "reminders";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function toEvery(raw: string): ReminderEvery | null {
  const m = /^(\d+)([dwm])$/.exec(raw);
  if (m === null || Number(m[1]) < 1) return null;
  return { n: Number(m[1]), unit: m[2] as ReminderEvery["unit"] };
}

function toReminder(record: YamlRecord): Reminder | null {
  const id = str(record.id).trim();
  const name = str(record.name).trim();
  const every = toEvery(str(record.every).trim());
  const next = str(record.next).trim();
  if (id === "" || name === "" || every === null || !DATE.test(next)) return null;
  const hint = optStr(record.hint);
  return { id, name, every, next, ...(hint === undefined ? {} : { hint }) };
}

/** Poprawne przypomnienia z vaulta; wpisy z błędem pomijane. */
export function readReminders(): Reminder[] {
  return readList(FILE, KEY)
    .map(toReminder)
    .filter((r): r is Reminder => r !== null);
}

/** Zmienia tylko pole `next` wpisu `id`; `false`, gdy takiego wpisu nie ma. */
export function setNext(id: string, next: string): Promise<boolean> {
  return updateList(FILE, KEY, (items) => {
    const i = items.findIndex((item) => str(item.id).trim() === id);
    if (i < 0) return null;
    return items.map((item, j) => (j === i ? { ...item, next } : item));
  });
}
