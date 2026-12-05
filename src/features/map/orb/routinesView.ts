import type { RoutineDto } from "@/contexts/bc_map/schemas";
import { formatTokens } from "./skillsUsageView";

export type RoutineFilter = "active" | "on_demand" | "paused" | "all";
export type RoutineSort = "tokens" | "name" | "next";

export function filterRoutines(items: RoutineDto[], f: RoutineFilter): RoutineDto[] {
  return f === "all" ? items : items.filter((i) => i.status === f);
}

export function countByStatus(items: RoutineDto[]): Record<RoutineFilter, number> {
  const out: Record<RoutineFilter, number> = {
    active: 0,
    on_demand: 0,
    paused: 0,
    all: items.length,
  };
  for (const i of items) out[i.status] += 1;
  return out;
}

const STATE_RANK = { count: 0, none: 1, unknown: 2 } as const;

const perWeek = (r: RoutineDto): number => (r.tokens.state === "count" ? r.tokens.perWeek : 0);
const nextOf = (r: RoutineDto): string => (r.schedule.type === "every" ? r.schedule.next : "￿");

/** Nowa tablica; „tokens”: liczby malejąco, potem „bez modelu”, potem nieznane (remis po nazwie). */
export function sortRoutines(items: RoutineDto[], s: RoutineSort): RoutineDto[] {
  const byName = (a: RoutineDto, b: RoutineDto) => a.name.localeCompare(b.name, "pl");
  return [...items].sort((a, b) => {
    if (s === "name") return byName(a, b);
    if (s === "next") return nextOf(a).localeCompare(nextOf(b)) || byName(a, b);
    return (
      STATE_RANK[a.tokens.state] - STATE_RANK[b.tokens.state] ||
      perWeek(b) - perWeek(a) ||
      byName(a, b)
    );
  });
}

/** „854,8k tok/tydz.” */
export function formatPerWeek(n: number): string {
  return `${formatTokens(n)} tok/tydz.`;
}
