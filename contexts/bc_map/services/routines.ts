import { listReminders } from "@/contexts/bc_reminders/services";
import { loadRoutineRegistry } from "../repositories";
import type { Routine, RoutineTokens, Routines, SkillUsage } from "../models";
import { getSkillsUsage } from "./skillUsage";

const HINT_SKILL = /^\/([a-z0-9][a-z0-9:-]*)$/;

const STATE_RANK: Record<RoutineTokens["state"], number> = { count: 0, none: 1, unknown: 2 };

/** Skill z użyciem w oknie: po slugu (Arsenał), a dla skilla spoza Arsenału po nazwie; brak wiersza = 0 użyć. */
function findUsage(usage: SkillUsage[], skill: string): SkillUsage | null {
  return usage.find((u) => u.slug === skill) ?? usage.find((u) => u.name === skill) ?? null;
}

/** Tokeny na tydzień wiersza powiązanego ze skillem (okno 7 dni, więc suma z okna to już tydzień). */
function skillTokens(usage: SkillUsage[], skill: string): RoutineTokens {
  return { state: "count", perWeek: findUsage(usage, skill)?.tokens ?? 0 };
}

/** Pierwszy token `hint` w postaci `/nazwa` (także `plugin:skill`); reszta jest ignorowana. */
function hintSkill(hint: string | undefined): string | null {
  const first = (hint ?? "").trim().split(/\s+/)[0] ?? "";
  return HINT_SKILL.exec(first)?.[1] ?? null;
}

function sortRoutines(items: Routine[]): Routine[] {
  return [...items].sort((a, b) => {
    const rank = STATE_RANK[a.tokens.state] - STATE_RANK[b.tokens.state];
    if (rank !== 0) return rank;
    const wa = a.tokens.state === "count" ? a.tokens.perWeek : 0;
    const wb = b.tokens.state === "count" ? b.tokens.perWeek : 0;
    return wb - wa || a.name.localeCompare(b.name, "pl");
  });
}

/**
 * Wszystkie rutyny: przypomnienia cykliczne, wbudowane „Szlify skilli” i rejestr `Routines/routines.yaml`.
 * Tokeny mają trzy stany (liczba / bez modelu / nieznane); suma w nagłówku liczy każdy skill raz.
 */
export async function getRoutines(
  opts: { refresh?: boolean; now?: number } = {}
): Promise<Routines> {
  const usage = (await getSkillsUsage(7, { refresh: opts.refresh, now: opts.now })).items;
  const registry = loadRoutineRegistry();
  const items: Routine[] = [];

  for (const r of await listReminders()) {
    const skill = hintSkill(r.hint);
    items.push({
      id: `reminder:${r.id}`,
      name: r.name,
      kind: "reminder",
      source: "reminder",
      status: "active",
      schedule: { type: "every", n: r.every.n, unit: r.every.unit, next: r.next },
      days: null,
      tokens: skill === null ? { state: "unknown" } : skillTokens(usage, skill),
      note: null,
      skill,
    });
  }

  items.push({
    id: "builtin:szlify-skilli",
    name: "Szlify skilli",
    kind: "app",
    source: "builtin",
    status: "active",
    schedule: { type: "onAppOpen" },
    days: null,
    tokens: { state: "none" },
    note: null,
    skill: null,
  });

  for (const e of registry.entries) {
    let tokens: RoutineTokens;
    if (e.model === false) tokens = { state: "none" };
    else if (e.skill !== null) tokens = skillTokens(usage, e.skill);
    else tokens = { state: "unknown" };
    items.push({
      id: `registry:${e.id}`,
      name: e.name,
      kind: e.kind,
      source: "registry",
      status: e.status,
      schedule:
        e.schedule === null ? { type: "text", text: "" } : { type: "text", text: e.schedule },
      days: e.days,
      tokens,
      note: e.note,
      skill: e.skill,
    });
  }

  // Suma: każdy skill raz, nawet gdy wskazuje go kilka rutyn.
  const perSkill = new Map<string, number>();
  for (const i of items) {
    if (i.skill !== null && i.tokens.state === "count") {
      const key = findUsage(usage, i.skill)?.name ?? i.skill;
      perSkill.set(key, i.tokens.perWeek);
    }
  }
  const totalTokensPerWeek = [...perSkill.values()].reduce((a, b) => a + b, 0);

  return {
    items: sortRoutines(items),
    skipped: registry.skipped,
    registryError: registry.error,
    totalTokensPerWeek,
  };
}
