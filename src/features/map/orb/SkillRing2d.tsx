"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { MapSkillGroupDto } from "@/contexts/bc_map/schemas";
import { useT } from "@/src/i18n/useT";
import { skillDots2d } from "./rings2d";

/** Część `OrbScene`, której potrzebuje pierścień (w testach podmieniana bez WebGL). */
export type SkillRingScene = {
  readonly currentMode: "2d" | "3d";
  readonly mix: number;
  project(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  skillRingRadiusPx(): number;
  addFrameListener(fn: () => void): () => void;
};

type Props = {
  scene: SkillRingScene | null;
  groups: MapSkillGroupDto[];
  /** P12: kategoria zaznaczona z zewnątrz (panel kategorii). */
  activeGroup: string | null;
  onHover: (groupId: string | null) => void;
  onPreview: (slug: string, name: string) => void;
};

/** Widoczny dopiero po zakończeniu morfologii do 2D (P8), jak ikona mózgu. */
const MORPH_DONE = 0.99;
/** Piksele z dokładnością 0,1 (bez szumu w rodzaju 3e-15 w stylach). */
const px = (v: number): number => Math.round(v * 10) / 10 + 0;

/**
 * Pierścień skilli wokół mózgu w 2D (spec `2026-12-01-mapa-pierscien-skilli-2d-design.md`): kropka = skill, łuki po
 * kategoriach z przerwami. Pozycje co klatkę z `scene.project` przez style elementów, bez renderu Reacta. Klikalne są
 * tylko kropki, reszta warstwy przepuszcza scroll i przeciąganie do płótna.
 */
export function SkillRing2d({ scene, groups, activeGroup, onHover, onPreview }: Props) {
  const t = useT();
  const dots = useMemo(() => {
    const { dots: list } = skillDots2d(
      groups.map((g) => ({ id: g.id, count: g.skills.length })),
      1
    );
    return list.map((d) => {
      const group = groups.find((g) => g.id === d.groupId) as MapSkillGroupDto;
      return { ...d, skill: group.skills[d.index], groupLabel: group.label };
    });
  }, [groups]);
  const centerRef = useRef<HTMLDivElement>(null);
  const circleRef = useRef<SVGCircleElement>(null);
  const titleRef = useRef<HTMLSpanElement>(null);
  const dotRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);
  const [hovered, setHovered] = useState<number | null>(null);

  useEffect(() => {
    if (!scene || dots.length === 0) return;
    const origin = new THREE.Vector3();
    const out = new THREE.Vector3();
    const handler = () => {
      const show = scene.currentMode === "2d" && scene.mix > MORPH_DONE;
      if (visibleRef.current !== show) {
        visibleRef.current = show;
        setVisible(show);
      }
      if (!show) return;
      scene.project(origin, out);
      centerRef.current?.style.setProperty("transform", `translate(${out.x}px, ${out.y}px)`);
      const r = scene.skillRingRadiusPx();
      circleRef.current?.setAttribute("r", String(r));
      titleRef.current?.style.setProperty("transform", `translate(-50%, ${-r - 22}px)`);
      dots.forEach((d, k) => {
        // Oś y ekranu rośnie w dół, a układu mapy w górę.
        const x = px(d.x * r);
        const y = px(-d.y * r);
        dotRefs.current[k]?.style.setProperty("transform", `translate(${x}px, ${y}px)`);
      });
    };
    return scene.addFrameListener(handler);
  }, [scene, dots]);

  if (!scene || dots.length === 0) return null;
  const active = hovered !== null ? dots[hovered].groupId : activeGroup;
  return (
    <div className={`orb-skills${active ? " has-active" : ""}`} hidden={!visible}>
      <div ref={centerRef} className="orb-skills__center">
        <svg className="orb-skills__ring" width="1" height="1" aria-hidden="true">
          <circle ref={circleRef} cx="0" cy="0" r="0" />
        </svg>
        <span ref={titleRef} className="orb-skills__title">
          {t("map:orbSkills")}
        </span>
        {dots.map((d, k) => (
          <button
            key={`${d.groupId}/${d.skill.slug}`}
            ref={(el) => {
              dotRefs.current[k] = el;
            }}
            type="button"
            className={`orb-skills__dot${d.groupId === active ? " is-active" : ""}`}
            aria-label={t("map:orbSkillDot", { name: d.skill.name, group: d.groupLabel })}
            onClick={() => onPreview(d.skill.slug, d.skill.name)}
            onMouseEnter={() => {
              setHovered(k);
              onHover(d.groupId);
            }}
            onMouseLeave={() => {
              setHovered(null);
              onHover(null);
            }}
          >
            {hovered === k ? (
              <span className="orb-skills__tip">{`${d.skill.name} · ${d.groupLabel}`}</span>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}
