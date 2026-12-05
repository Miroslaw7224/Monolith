import { DomainError } from "@/lib/errors";
import type { Task } from "../models";
import {
  appendTaskLine,
  readTasks,
  removeTaskLine,
  stripGeneratedBy,
  updateTaskLines,
} from "@/lib/nexus/markdown-edit";
import type { TaskLine } from "@/lib/nexus/task-line";
import { readVaultFile, updateVaultFile } from "@/lib/nexus/vault-fs";
import { generateId, nowIso } from "@/lib/nexus/record-helpers";

const FILE = "Tasks/tasks.md";

/** Wartownik: `fn` nic nie zmieniło, więc plik nie jest zapisywany. */
class NoChange extends Error {}

/**
 * Odczyt, zmiana i atomowy zapis `Tasks/tasks.md`. `fn` zwraca nowy tekst albo `null` (brak zmiany).
 * Pierwszy zapis aplikacji usuwa `generated_by` z frontmattera (T3).
 */
async function edit(fn: (current: string | null) => string | null): Promise<void> {
  try {
    await updateVaultFile(FILE, (current) => {
      const next = fn(current);
      if (next === null) throw new NoChange();
      return stripGeneratedBy(next);
    });
  } catch (err) {
    if (err instanceof NoChange) return;
    throw err;
  }
}

function toRecord(t: TaskLine): Task {
  return {
    id: t.id,
    title: t.title,
    link: t.link,
    description: t.description,
    status: t.status,
    due_date: t.due_date,
    priority: t.priority,
    // ręcznie wpisane puste `[project:: ]` = brak projektu
    project: t.project || undefined,
    order: t.order ?? undefined,
    created_at: t.created_at ?? undefined,
    updated_at: t.updated_at ?? undefined,
  };
}

function timeOf(iso: string | undefined): number {
  const time = Date.parse(iso ?? "");
  return Number.isNaN(time) ? 0 : time;
}

/** `order` rosnąco (brak = 999999), potem `created_at` malejąco, potem `id` (T6). */
function compare(a: Task, b: Task): number {
  const orderDiff = (a.order ?? 999999) - (b.order ?? 999999);
  if (orderDiff !== 0) return orderDiff;
  const createdDiff = timeOf(b.created_at) - timeOf(a.created_at);
  if (createdDiff !== 0) return createdDiff;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export async function getTasks(): Promise<Task[]> {
  const text = readVaultFile(FILE)?.text ?? null;
  return readTasks(text).map(toRecord).sort(compare);
}

export async function createTask(data: {
  title: string;
  link?: string;
  description?: string;
  status?: Task["status"];
  due_date?: string | null;
  priority?: number | null;
  project?: string | null;
}): Promise<Task> {
  let created: TaskLine | undefined;
  await edit((current) => {
    const now = nowIso();
    const line: TaskLine = {
      id: generateId(new Set(readTasks(current).map((t) => t.id))),
      title: data.title ?? "",
      status: data.status ?? "todo",
      link: data.link ?? "",
      description: data.description ?? "",
      due_date: data.due_date ?? null,
      priority: data.priority ?? null,
      project: data.project ?? null,
      order: 0,
      created_at: now,
      updated_at: now,
    };
    created = line;
    return appendTaskLine(current, line);
  });
  return toRecord(created as TaskLine);
}

export async function updateTask(
  taskId: string,
  data: Partial<{
    title: string;
    link: string;
    description: string;
    status: Task["status"];
    due_date: string | null;
    priority: number | null;
    project: string | null;
    order: number;
  }>
): Promise<void> {
  const patch = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
  await edit((current) => {
    const { text, missing } = updateTaskLines(current ?? "", [taskId], (t) => ({
      ...t,
      ...patch,
      updated_at: nowIso(),
    }));
    if (missing.length > 0) throw new DomainError("Task not found", 404);
    return text;
  });
}

/** Najstarsze otwarte (`todo` albo `in_progress`) zadanie o tym tytule; remis po `id`. */
export async function findOpenTaskByTitle(title: string): Promise<Task | null> {
  const open = (await getTasks()).filter(
    (t) => t.title === title && (t.status === "todo" || t.status === "in_progress")
  );
  open.sort((a, b) => timeOf(a.created_at) - timeOf(b.created_at) || (a.id < b.id ? -1 : 1));
  return open[0] ?? null;
}

/** Dopisuje `- [ ] <punkt>` do opisu zadania; punkt, którego linia już jest w opisie, jest pomijany. */
export async function appendChecklistItems(taskId: string, items: string[]): Promise<void> {
  await edit((current) => {
    const { text, missing } = updateTaskLines(current ?? "", [taskId], (t) => {
      const lines = t.description === "" ? [] : t.description.split("\n");
      const fresh = items.map((i) => `- [ ] ${i}`).filter((l) => !lines.includes(l));
      if (fresh.length === 0) return t;
      return { ...t, description: [...lines, ...fresh].join("\n"), updated_at: nowIso() };
    });
    if (missing.length > 0) throw new DomainError("Task not found", 404);
    return text;
  });
}

export async function reorderTasks(taskIds: string[]): Promise<void> {
  if (taskIds.length === 0) return;
  const index = new Map<string, number>();
  taskIds.forEach((id, position) => index.set(id, position));
  await edit((current) => {
    const { text, missing } = updateTaskLines(current ?? "", taskIds, (t) => {
      const order = index.get(t.id) as number;
      return t.order === order ? t : { ...t, order };
    });
    if (missing.length > 0) {
      throw new DomainError(`Task not found: ${missing.join(",")}`, 404);
    }
    return text;
  });
}

export async function deleteTask(taskId: string): Promise<void> {
  await edit((current) => removeTaskLine(current ?? "", taskId));
}
