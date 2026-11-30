"use client";

import React from "react";
import { useT } from "@/src/i18n/useT";

export type LegendCluster = { id: string; label: string; color: string; count: number };

/** Legenda kategorii: kolor = ten sam co w 3D i 2D; klik izoluje kategorię (reszta przygaszona). */
export function CategoryLegend({
  clusters,
  isolated,
  onIsolate,
}: {
  clusters: LegendCluster[];
  isolated: number | null;
  onIsolate: (index: number | null) => void;
}) {
  const t = useT();
  return (
    <ul className="orb-legend" aria-label={t("map:orbLegendAria")}>
      {clusters.map((c, i) => (
        <li key={c.id}>
          <button
            type="button"
            className={`orb-legend__item${isolated === i ? " is-active" : ""}${
              isolated !== null && isolated !== i ? " is-dim" : ""
            }`}
            style={{ "--c": c.color } as React.CSSProperties}
            aria-pressed={isolated === i}
            onClick={() => onIsolate(isolated === i ? null : i)}
          >
            <span className="orb-legend__dot" aria-hidden="true" />
            <span className="orb-legend__label">{c.label}</span>
            <span className="orb-legend__count">{c.count}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
