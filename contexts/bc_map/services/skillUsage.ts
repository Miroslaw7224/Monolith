import { listArsenal } from "@/contexts/bc_arsenal/services";
import { loadSkillEvents } from "../repositories";
import type { SkillUsage, SkillsUsage } from "../models";

const TTL_MS = 60_000;
const cache = new Map<number, { at: number; value: SkillsUsage }>();

export function clearSkillsUsageCache(): void {
  cache.clear();
}

/**
 * Użycie skilli w ostatnich `days` dniach, malejąco po liczbie użyć. Zawiera też skille Arsenału z `uses: 0`.
 * Polecenia (`/nazwa`) liczą się tylko dla skilli z Arsenału (reszta to polecenia wbudowane: `/clear`, `/model`).
 */
export async function getSkillsUsage(
  days: 7 | 30,
  opts: { now?: number; refresh?: boolean } = {}
): Promise<SkillsUsage> {
  const hit = cache.get(days);
  if (hit && opts.refresh !== true && Date.now() - hit.at < TTL_MS) return hit.value;

  const now = opts.now ?? Date.now();
  const { events, warnings } = await loadSkillEvents(days, now);

  const arsenal = new Map<string, { slug: string; name: string }>();
  for (const e of listArsenal().entries) {
    if (e.kind !== "skill") continue;
    arsenal.set(e.slug, { slug: e.slug, name: e.name });
  }
  const byName = new Map([...arsenal.values()].map((a) => [a.name.toLowerCase(), a]));

  const rows = new Map<string, SkillUsage>();
  for (const a of arsenal.values()) rows.set(a.slug, { name: a.name, slug: a.slug, uses: 0, tokens: 0 });

  for (const ev of events) {
    const known = arsenal.get(ev.skill) ?? byName.get(ev.skill);
    if (known === undefined && ev.source === "command") continue;
    const key = known?.slug ?? ev.skill;
    const row = rows.get(key) ?? { name: ev.skill, slug: null, uses: 0, tokens: 0 };
    row.uses += 1;
    row.tokens += ev.tokens;
    rows.set(key, row);
  }

  const items = [...rows.values()].sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name));
  const value: SkillsUsage = { days, items, warnings };
  cache.set(days, { at: Date.now(), value });
  return value;
}
