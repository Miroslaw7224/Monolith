"use client";

import React, { useMemo, useState } from "react";
import type { SkillUsageDto, SkillsUsageDto } from "@/contexts/bc_map/schemas";
import { useT } from "@/src/i18n/useT";
import {
  circleLabel,
  formatTokens,
  measureValue,
  packCircles,
  rankSkills,
  type Measure,
} from "./skillsUsageView";

export type SkillsUsageViewProps = {
  /** Wyjście z widoku: elementy zanikają (scena rozwija mapę), zanim widok zostanie odmontowany. */
  leaving?: boolean;
  data: SkillsUsageDto | null;
  error: boolean;
  days: 7 | 30;
  onDays: (d: 7 | 30) => void;
  onRefresh: () => void;
  onOpenSkill: (slug: string, name: string) => void;
};

const CIRCLES = { w: 640, h: 640 };

/** Widok „Skille” w Mapie: koła i lista użycia z logów Claude Code (spec 2026-12-05-mapa-widok-skille). */
export function SkillsUsageView(p: SkillsUsageViewProps) {
  const t = useT();
  const [measure, setMeasure] = useState<Measure>("uses");
  const [onlyUsed, setOnlyUsed] = useState(true);

  // Spóźniona odpowiedź dla innego okna niż wybrane nie pokazuje starych liczb (wyścig 7/30 dni).
  const data = p.data !== null && p.data.days === p.days ? p.data : null;
  const ranked = useMemo(
    () => (data ? rankSkills([...data.items], measure, onlyUsed) : []),
    [data, measure, onlyUsed]
  );
  const circles = useMemo(() => packCircles(ranked, measure, CIRCLES), [ranked, measure]);
  const max = ranked.length > 0 ? measureValue(ranked[0], measure) : 0;

  const seg = (active: boolean) => `orb-seg__btn${active ? " is-active" : ""}`;
  const open = (i: SkillUsageDto) =>
    i.slug !== null ? () => p.onOpenSkill(i.slug as string, i.name) : undefined;

  const measures: [Measure, string][] = [
    ["uses", t("map:skillsMeasureUses")],
    ["perWeek", t("map:skillsMeasurePerWeek")],
    ["perRun", t("map:skillsMeasurePerRun")],
  ];

  return (
    <section
      className={`orb-skillsview${p.leaving ? " is-leaving" : ""}`}
      aria-label={t("map:skillsViewAria")}
      data-testid="skills-view"
    >
      <div className="orb-skillsview__bar">
        <div className="orb-seg" role="group">
          {measures.map(([m, label]) => (
            <button
              key={m}
              type="button"
              className={seg(measure === m)}
              aria-pressed={measure === m}
              onClick={() => setMeasure(m)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="orb-skillsview__summary" data-testid="skills-summary">
          {data
            ? t("map:skillsSummary", {
                days: data.days,
                tokens: formatTokens(data.totalTokens),
                uses: data.totalUses,
              })
            : null}
        </div>
        <div className="orb-skillsview__right">
          <div className="orb-seg" role="group">
            {([7, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                className={seg(p.days === d)}
                aria-pressed={p.days === d}
                onClick={() => p.onDays(d)}
              >
                {t(d === 7 ? "map:skillsDays7" : "map:skillsDays30")}
              </button>
            ))}
          </div>
          <div className="orb-seg" role="group">
            <button
              type="button"
              className={seg(onlyUsed)}
              aria-pressed={onlyUsed}
              onClick={() => setOnlyUsed(true)}
            >
              {t("map:skillsUsed")}
            </button>
            <button
              type="button"
              className={seg(!onlyUsed)}
              aria-pressed={!onlyUsed}
              onClick={() => setOnlyUsed(false)}
            >
              {t("map:skillsAll", { n: data?.items.length ?? 0 })}
            </button>
          </div>
          <button type="button" className="orb-chip" onClick={p.onRefresh}>
            {t("map:skillsRefresh")}
          </button>
        </div>
      </div>

      {p.error ? (
        <p className="orb-skillsview__msg" role="alert">
          {t("map:skillsError")}
        </p>
      ) : data === null ? (
        <p className="orb-skillsview__msg">{t("map:skillsLoading")}</p>
      ) : ranked.length === 0 ? (
        <p className="orb-skillsview__msg">{t("map:skillsEmptyUsed")}</p>
      ) : (
        <div className="orb-skillsview__body">
          <svg
            className="orb-skillsview__circles"
            viewBox={`0 0 ${CIRCLES.w} ${CIRCLES.h}`}
            role="img"
            aria-label={t("map:skillsCirclesAria")}
          >
            <defs>
              <radialGradient id="orb-skills-fill" cx="35%" cy="30%" r="80%">
                <stop offset="0%" stopColor="#ff9a6b" stopOpacity="0.55" />
                <stop offset="55%" stopColor="#d97757" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#3a1d14" stopOpacity="0.55" />
              </radialGradient>
            </defs>
            {circles.map((c, idx) => {
              const label = circleLabel(c.item.name, c.r);
              // Koło wyrasta ze środka sceny (tam zapadają się kropki notatek): start = przesunięcie do środka.
              const enter = {
                "--dx": `${CIRCLES.w / 2 - c.x}px`,
                "--dy": `${CIRCLES.h / 2 - c.y}px`,
                animationDelay: `${0.25 + Math.min(idx, 40) * 0.025}s`,
              } as React.CSSProperties;
              return (
                <g key={c.item.name} className="orb-skillsview__enter" style={enter}>
                  <g
                    className={`orb-skillsview__circle${c.item.slug !== null ? " is-clickable" : ""}`}
                    style={{ animationDelay: `${(idx % 9) * 0.45}s` }}
                    onClick={open(c.item)}
                  >
                    <circle cx={c.x} cy={c.y} r={c.r} fill="url(#orb-skills-fill)" />
                    <ellipse
                      className="orb-skillsview__shine"
                      cx={c.x - c.r * 0.34}
                      cy={c.y - c.r * 0.42}
                      rx={c.r * 0.32}
                      ry={c.r * 0.15}
                      transform={`rotate(-35 ${c.x - c.r * 0.34} ${c.y - c.r * 0.42})`}
                    />
                    {label ? (
                      <text x={c.x} y={c.y - 1} textAnchor="middle" fontSize={label.size}>
                        {label.text}
                      </text>
                    ) : null}
                    {label && c.r > 30 ? (
                      <text
                        x={c.x}
                        y={c.y + label.size + 1}
                        textAnchor="middle"
                        className="is-sub"
                        fontSize={label.size * 0.85}
                      >
                        {t("map:skillsUses", { n: c.item.uses })}
                      </text>
                    ) : null}
                  </g>
                </g>
              );
            })}
          </svg>

          <ol className="orb-skillsview__list" aria-label={t("map:skillsListAria")}>
            {ranked.map((i, idx) => {
              const share = max > 0 ? (measureValue(i, measure) / max) * 100 : 0;
              const body = (
                <>
                  <span className="orb-skillsview__rank">{idx + 1}</span>
                  <span className="orb-skillsview__main">
                    <span className="orb-skillsview__head">
                      <span className="orb-skillsview__name">{i.name}</span>
                      <span className="orb-skillsview__uses" data-testid="row-uses">
                        {t("map:skillsUses", { n: i.uses })}
                      </span>
                    </span>
                    <span className="orb-skillsview__track" aria-hidden>
                      <span className="orb-skillsview__fill" style={{ width: `${share}%` }} />
                    </span>
                    <span className="orb-skillsview__meta" data-testid="row-meta">
                      {t("map:skillsRowMeta", { uses: i.uses, tokens: formatTokens(i.tokens) })}
                    </span>
                  </span>
                </>
              );
              return (
                <li key={i.name}>
                  {i.slug !== null ? (
                    <button type="button" className="orb-skillsview__row" onClick={open(i)}>
                      {body}
                    </button>
                  ) : (
                    <div className="orb-skillsview__row">{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
