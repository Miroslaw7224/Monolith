"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { MapSkillGroupDto } from "@/contexts/bc_map/schemas";
import { useT } from "@/src/i18n/useT";
import type { SkillSlots } from "./layouts/types";

/** Część `OrbScene`, której potrzebują kropki skilli (w testach podmieniana bez WebGL). */
export type SkillRingScene = {
  readonly currentMode: "2d" | "3d";
  readonly mix: number;
  project(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  pxPerUnitAt(p: THREE.Vector3): number;
  skillSlots(): SkillSlots | null;
  addFrameListener(fn: () => void): () => void;
};

type Props = {
  scene: SkillRingScene | null;
  groups: MapSkillGroupDto[];
  /** Kategoria zaznaczona z zewnątrz (panel kategorii). */
  activeGroup: string | null;
  /** Izolowana inna kategoria notatek: skille przygaszone jak reszta. */
  dimmed: boolean;
  onHover: (groupId: string | null) => void;
  onPreview: (slug: string, name: string) => void;
};

/** Widoczne dopiero po zakończeniu morfologii do 2D, jak ikona mózgu. */
const MORPH_DONE = 0.99;
/** Piksele z dokładnością 0,1 (bez szumu w rodzaju 3e-15 w stylach). */
const px = (v: number): number => Math.round(v * 10) / 10 + 0;

/**
 * Skille w 2D: kropka = skill, w miejscach z układu (`scene.skillSlots()`): w Circle i Force bąbel jak kategoria,
 * w Rings pierścień wokół mózgu. Pozycje i rozmiary co klatkę przez style elementów, bez renderu Reacta. Klikalne są
 * tylko kropki; reszta warstwy przepuszcza scroll i przeciąganie do płótna.
 */
export function SkillRing2d({ scene, groups, activeGroup, dimmed, onHover, onPreview }: Props) {
  const t = useT();
  const dots = useMemo(
    () =>
      groups.flatMap((g) =>
        g.skills.map((skill) => ({ skill, groupId: g.id, groupLabel: g.label }))
      ),
    [groups]
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const dotRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);
  const [hovered, setHovered] = useState<number | null>(null);

  useEffect(() => {
    if (!scene || dots.length === 0) return;
    const world = new THREE.Vector3();
    const out = new THREE.Vector3();
    const handler = () => {
      const slots = scene.skillSlots();
      const show = scene.currentMode === "2d" && scene.mix > MORPH_DONE && slots !== null;
      if (visibleRef.current !== show) {
        visibleRef.current = show;
        setVisible(show);
      }
      if (!show || !slots) return;
      rootRef.current?.classList.toggle("is-ring", !slots.disk);
      dots.forEach((_, k) => {
        world.set(slots.positions[k * 3], slots.positions[k * 3 + 1], 0);
        scene.project(world, out);
        const d = Math.max(3, 2 * slots.radii[k] * scene.pxPerUnitAt(world));
        const el = dotRefs.current[k];
        if (!el) return;
        el.style.setProperty("transform", `translate(${px(out.x)}px, ${px(out.y)}px)`);
        el.style.setProperty("--d", `${px(d)}px`);
      });
      world.set(slots.center[0], slots.center[1], 0);
      scene.project(world, out);
      const r = slots.radius * scene.pxPerUnitAt(world);
      const bubble = bubbleRef.current;
      if (bubble) {
        bubble.style.setProperty("transform", `translate(${px(out.x)}px, ${px(out.y)}px)`);
        bubble.style.setProperty("--r", `${px(r)}px`);
        bubble.style.setProperty("opacity", slots.bubble ? "1" : "0");
      }
      world.set(slots.label[0], slots.label[1], 0);
      scene.project(world, out);
      const label = labelRef.current;
      if (label) {
        label.style.setProperty(
          "transform",
          `translate(${px(out.x)}px, ${px(out.y)}px) translate(-50%, -50%)`
        );
        // Jak etykiety kategorii: w małym bąblu (< 24 px) bez podpisu; pierścień w Rings zawsze podpisany.
        label.style.setProperty("opacity", !slots.bubble || r >= 24 ? "1" : "0");
      }
    };
    return scene.addFrameListener(handler);
  }, [scene, dots]);

  if (!scene || dots.length === 0) return null;
  const active = hovered !== null ? dots[hovered].groupId : activeGroup;
  const cls = ["orb-skills", active ? "has-active" : "", dimmed ? "is-dimmed" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div ref={rootRef} className={cls} hidden={!visible}>
      <div ref={bubbleRef} className="orb-skills__bubble" aria-hidden="true" />
      <span ref={labelRef} className="orb-label orb-skills__label" aria-hidden="true">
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
  );
}
