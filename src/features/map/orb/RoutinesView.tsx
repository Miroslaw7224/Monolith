"use client";

import React, { useMemo, useState } from "react";
import { AppWindow, Bell, Server, Sparkles, Webhook, type LucideIcon } from "lucide-react";
import type { RoutineDto, RoutinesDto } from "@/contexts/bc_map/schemas";
import { useT } from "@/src/i18n/useT";
import {
  countByStatus,
  filterRoutines,
  sortRoutines,
  type RoutineFilter,
  type RoutineSort,
} from "./routinesView";
import { formatTokens } from "./skillsUsageView";

export type RoutinesViewProps = {
  /** Wyjście z widoku: elementy zanikają (scena rozwija mapę), zanim widok zostanie odmontowany. */
  leaving?: boolean;
  data: RoutinesDto | null;
  error: boolean;
  onRefresh: () => void;
};

const DAY_KEYS = {
  mon: "map:routinesDayMon",
  tue: "map:routinesDayTue",
  wed: "map:routinesDayWed",
  thu: "map:routinesDayThu",
  fri: "map:routinesDayFri",
  sat: "map:routinesDaySat",
  sun: "map:routinesDaySun",
} as const;

const KIND_KEYS = {
  app: "map:routinesKindApp",
  system: "map:routinesKindSystem",
  hook: "map:routinesKindHook",
  skill: "map:routinesKindSkill",
  reminder: "map:routinesKindReminder",
} as const;

const KIND_ICONS: Record<RoutineDto["kind"], LucideIcon> = {
  app: AppWindow,
  system: Server,
  hook: Webhook,
  skill: Sparkles,
  reminder: Bell,
};

const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

const UNIT_KEYS = {
  d: "map:routinesEveryD",
  w: "map:routinesEveryW",
  m: "map:routinesEveryM",
} as const;

const STATUS_KEYS = {
  active: "map:routinesFilterActive",
  on_demand: "map:routinesFilterOnDemand",
  paused: "map:routinesFilterPaused",
} as const;

/** Widok „Rutyny” w Mapie: lista automatyzacji z tokenami na tydzień (spec 2026-12-05-rutyny-design). */
export function RoutinesView(p: RoutinesViewProps) {
  const t = useT();
  const [filter, setFilter] = useState<RoutineFilter>("active");
  const [sort, setSort] = useState<RoutineSort>("tokens");

  const counts = useMemo(() => countByStatus(p.data?.routines ?? []), [p.data]);
  const rows = useMemo(
    () => (p.data ? sortRoutines(filterRoutines(p.data.routines, filter), sort) : []),
    [p.data, filter, sort]
  );

  const seg = (active: boolean) => `orb-seg__btn${active ? " is-active" : ""}`;
  const filters: [RoutineFilter, string][] = [
    ["active", t("map:routinesFilterActive")],
    ["on_demand", t("map:routinesFilterOnDemand")],
    ["paused", t("map:routinesFilterPaused")],
    ["all", t("map:routinesFilterAll")],
  ];
  const sorts: [RoutineSort, string][] = [
    ["tokens", t("map:routinesSortTokens")],
    ["name", t("map:routinesSortName")],
    ["next", t("map:routinesSortNext")],
  ];

  const scheduleText = (r: RoutineDto): string => {
    const s = r.schedule;
    if (s.type === "onAppOpen") return t("map:routinesOnAppOpen");
    if (s.type === "text") return s.text;
    return `${t(UNIT_KEYS[s.unit], { n: s.n })}, ${t("map:routinesNext", { date: s.next })}`;
  };

  const tokens = (r: RoutineDto) => {
    if (r.tokens.state === "count")
      return (
        <span data-testid="routine-tokens">
          {t("map:routinesTokensPerWeek", { tokens: formatTokens(r.tokens.perWeek) })}
        </span>
      );
    if (r.tokens.state === "none")
      return (
        <span data-testid="routine-tokens" className="is-muted">
          {t("map:routinesTokensNone")}
        </span>
      );
    return (
      <span data-testid="routine-tokens" title={t("map:routinesTokensUnknownHint")}>
        —
      </span>
    );
  };

  return (
    <section
      className={`orb-routinesview${p.leaving ? " is-leaving" : ""}`}
      aria-label={t("map:routinesViewAria")}
      data-testid="routines-view"
    >
      <div className="orb-routinesview__bar">
        <div className="orb-seg" role="group">
          {filters.map(([f, label]) => (
            <button
              key={f}
              type="button"
              className={seg(filter === f)}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {label} {counts[f]}
            </button>
          ))}
        </div>
        <div className="orb-routinesview__summary" data-testid="routines-summary">
          {p.data
            ? t("map:routinesSummary", { tokens: formatTokens(p.data.totalTokensPerWeek) })
            : null}
        </div>
        <div className="orb-routinesview__right">
          <div className="orb-seg" role="group" aria-label={t("map:routinesSortAria")}>
            {sorts.map(([s, label]) => (
              <button
                key={s}
                type="button"
                className={seg(sort === s)}
                aria-pressed={sort === s}
                onClick={() => setSort(s)}
              >
                {label}
              </button>
            ))}
          </div>
          <button type="button" className="orb-chip" onClick={p.onRefresh}>
            {t("map:routinesRefresh")}
          </button>
        </div>
      </div>

      {p.data?.registryError ? (
        <p className="orb-routinesview__warn" data-testid="routines-registry-warning">
          {t("map:routinesRegistryError")}
        </p>
      ) : null}
      {p.data && p.data.skipped > 0 ? (
        <p className="orb-routinesview__warn">{t("map:routinesSkipped", { n: p.data.skipped })}</p>
      ) : null}

      {p.error ? (
        <p className="orb-routinesview__msg" role="alert">
          {t("map:routinesError")}
        </p>
      ) : p.data === null ? (
        <p className="orb-routinesview__msg">{t("map:routinesLoading")}</p>
      ) : rows.length === 0 ? (
        <p className="orb-routinesview__msg">{t("map:routinesEmpty")}</p>
      ) : (
        <ol className="orb-routinesview__list" aria-label={t("map:routinesListAria")}>
          {rows.map((r) => {
            const Icon = KIND_ICONS[r.kind];
            return (
              <li key={r.id} className="orb-routinesview__row" data-testid="routine-row">
                <span className="orb-routinesview__icon" title={t(KIND_KEYS[r.kind])}>
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="orb-routinesview__main">
                  <span className="orb-routinesview__name">{r.name}</span>
                  <span className="orb-routinesview__meta">
                    {scheduleText(r)}
                    {r.note ? ` · ${r.note}` : ""}
                  </span>
                  {r.days ? (
                    <span className="orb-routinesview__days" data-testid={`routine-days-${r.id}`}>
                      {WEEK.map((d) => (
                        <span key={d} className={r.days?.includes(d) ? "is-on" : undefined}>
                          {t(DAY_KEYS[d])}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </span>
                <span className="orb-routinesview__side">
                  <span className="orb-routinesview__tokens">{tokens(r)}</span>
                  <span className={`orb-routinesview__status is-${r.status}`}>
                    {t(STATUS_KEYS[r.status])}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
