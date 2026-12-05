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
  /** Widok „Skille” (użycie z logów) jest trzecim przyciskiem obok 3D Orb i 2D Map. */
  skillsActive: boolean;
  onSkills: () => void;
  /** Widok „Rutyny” (osobny od „Skille”): czwarty przycisk grupy, widoczny tylko gdy podano `onRoutines`. */
  routinesActive?: boolean;
  onRoutines?: () => void;
  /** Wyszukiwarka (Task 11) i zakładki wstawiane przez rodzica. */
  children?: React.ReactNode;
};

/** Górny pasek nowej mapy: tryb, układ 2D, ruch, dopasowanie. */
export function OrbToolbar(p: OrbToolbarProps) {
  const t = useT();
  const seg = (active: boolean) => `orb-seg__btn${active ? " is-active" : ""}`;
  const overlay = p.skillsActive || p.routinesActive === true;
  return (
    <div className="orb-toolbar" role="toolbar" aria-label={t("map:orbToolbarAria")}>
      <div className="orb-seg" role="group">
        <button
          type="button"
          className={seg(p.mode === "3d" && !overlay)}
          aria-pressed={p.mode === "3d" && !overlay}
          onClick={() => p.onMode("3d")}
        >
          {t("map:orbMode3d")}
        </button>
        <button
          type="button"
          className={seg(p.mode === "2d" && !overlay)}
          aria-pressed={p.mode === "2d" && !overlay}
          onClick={() => p.onMode("2d")}
        >
          {t("map:orbMode2d")}
        </button>
        <button
          type="button"
          className={seg(p.skillsActive)}
          aria-pressed={p.skillsActive}
          onClick={p.onSkills}
        >
          {t("map:orbSkills")}
        </button>
        {p.onRoutines ? (
          <button
            type="button"
            className={seg(p.routinesActive === true)}
            aria-pressed={p.routinesActive === true}
            onClick={p.onRoutines}
          >
            {t("map:orbRoutines")}
          </button>
        ) : null}
      </div>
      {p.mode === "2d" && !overlay ? (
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
