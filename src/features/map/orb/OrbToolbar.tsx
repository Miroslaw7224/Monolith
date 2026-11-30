"use client";

import React from "react";
import { useT } from "@/src/i18n/useT";
import type { SceneMode } from "./scene/OrbScene";

export type Layout2d = "circle" | "force" | "rings";

export type OrbToolbarProps = {
  mode: SceneMode;
  layout2d: Layout2d;
  motion: boolean;
  onMode: (m: SceneMode) => void;
  onLayout2d: (l: Layout2d) => void;
  onMotion: (on: boolean) => void;
  onFit: () => void;
  /** Wyszukiwarka (Task 11) i zakładki wstawiane przez rodzica. */
  children?: React.ReactNode;
};

/** Górny pasek nowej mapy: tryb, układ 2D, ruch, dopasowanie. */
export function OrbToolbar(p: OrbToolbarProps) {
  const t = useT();
  const seg = (active: boolean) => `orb-seg__btn${active ? " is-active" : ""}`;
  return (
    <div className="orb-toolbar" role="toolbar" aria-label={t("map:orbToolbarAria")}>
      <div className="orb-seg" role="group">
        <button
          type="button"
          className={seg(p.mode === "3d")}
          aria-pressed={p.mode === "3d"}
          onClick={() => p.onMode("3d")}
        >
          {t("map:orbMode3d")}
        </button>
        <button
          type="button"
          className={seg(p.mode === "2d")}
          aria-pressed={p.mode === "2d"}
          onClick={() => p.onMode("2d")}
        >
          {t("map:orbMode2d")}
        </button>
      </div>
      {p.mode === "2d" ? (
        <div className="orb-seg" role="group">
          <button
            type="button"
            className={seg(p.layout2d === "circle")}
            aria-pressed={p.layout2d === "circle"}
            onClick={() => p.onLayout2d("circle")}
          >
            {t("map:orbCircle")}
          </button>
          <button
            type="button"
            className={seg(p.layout2d === "force")}
            aria-pressed={p.layout2d === "force"}
            onClick={() => p.onLayout2d("force")}
          >
            {t("map:orbForce")}
          </button>
          <button
            type="button"
            className={seg(p.layout2d === "rings")}
            aria-pressed={p.layout2d === "rings"}
            onClick={() => p.onLayout2d("rings")}
          >
            {t("map:orbRings")}
          </button>
        </div>
      ) : null}
      <button
        type="button"
        className={`orb-chip${p.motion ? " is-active" : ""}`}
        aria-pressed={p.motion}
        onClick={() => p.onMotion(!p.motion)}
      >
        {t("map:orbMotion")}
      </button>
      <button type="button" className="orb-chip" onClick={p.onFit}>
        {t("map:orbFit")}
      </button>
      {p.children}
    </div>
  );
}
