"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { MapBrainDto } from "@/contexts/bc_map/schemas";
import { useT } from "@/src/i18n/useT";
import { brainLeaves } from "./brainLinks";

/** Część `OrbScene`, której potrzebuje nakładka (w testach podmieniana bez WebGL). */
export type BrainScene = {
  readonly currentMode: "2d" | "3d";
  readonly mix: number;
  project(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  brainLeafRadiusPx(): number;
  onFrame: (() => void) | null;
};

type Props = {
  scene: BrainScene | null;
  brain: MapBrainDto | null;
  /** Mózg przypięty (klik ikony): podpisy liści widoczne. */
  selected: boolean;
  onToggle: () => void;
  onHover: (on: boolean) => void;
};

/** Widoczna dopiero po zakończeniu morfologii do 2D (B11), nie według stanu Reacta. */
const MORPH_DONE = 0.99;

/** Ikona mózgu (od użytkownika), viewBox 600×600. */
const BRAIN_GLYPH =
  "M525 273.7h75v77.6h-75V427h-37.2v73H450v-73h-37.2v73H375v-73H225v73h-37.8v-73H150v73h-37.8v-73H75v-75.7H0v-77.6h75V125h450zm-375 0h37.2v-71.1H150zm262.8 0H450v-71.1h-37.2z";

/** Kąt liścia `k` z `n` na okręgu wokół ikony; pierwszy u góry. */
const leafAngle = (k: number, n: number): number => (2 * Math.PI * k) / n - Math.PI / 2;
/** Liść po lewej stronie ikony: podpis na zewnątrz okręgu, czyli w lewo od kropki. */
const leafOnLeft = (k: number, n: number): boolean => Math.cos(leafAngle(k, n)) < -1e-6;

/**
 * Ikona „CLAUDE.md” w (0,0) mapy 2D z liśćmi (pliki spoza mapy) na okręgu wokół (B11, B13). Pozycja co klatkę z
 * `scene.project` przez style elementów, bez renderu Reacta; render tylko przy zmianie widoczności. Klikalna jest
 * tylko ikona, reszta warstwy przepuszcza scroll i przeciąganie do płótna.
 */
export function BrainOverlay({ scene, brain, selected, onToggle, onHover }: Props) {
  const t = useT();
  const leaves = useMemo(() => brainLeaves({ brain }), [brain]);
  const centerRef = useRef<HTMLDivElement>(null);
  const leafRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const lineRefs = useRef<(SVGLineElement | null)[]>([]);
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);

  useEffect(() => {
    if (!scene || !brain) return;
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
      const r = scene.brainLeafRadiusPx();
      leaves.forEach((_, k) => {
        const a = leafAngle(k, leaves.length);
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        leafRefs.current[k]?.style.setProperty("transform", `translate(${x}px, ${y}px)`);
        lineRefs.current[k]?.setAttribute("x2", String(x));
        lineRefs.current[k]?.setAttribute("y2", String(y));
      });
    };
    scene.onFrame = handler;
    return () => {
      if (scene.onFrame === handler) scene.onFrame = null;
    };
  }, [scene, brain, leaves]);

  if (!scene || !brain) return null;
  return (
    <div className="orb-brain" hidden={!visible}>
      <div ref={centerRef} className="orb-brain__center">
        <svg className="orb-brain__lines" width="1" height="1" aria-hidden="true">
          {leaves.map((label, k) => (
            <line
              key={label}
              ref={(el) => {
                lineRefs.current[k] = el;
              }}
              x1="0"
              y1="0"
              x2="0"
              y2="0"
            />
          ))}
        </svg>
        {leaves.map((label, k) => (
          <span
            key={label}
            ref={(el) => {
              leafRefs.current[k] = el;
            }}
            className={`orb-brain__leaf${leafOnLeft(k, leaves.length) ? " orb-brain__leaf--left" : ""}`}
          >
            <span className="orb-brain__dot" />
            {selected ? <span className="orb-brain__leaf-label">{label}</span> : null}
          </span>
        ))}
        <button
          type="button"
          className="orb-brain__icon"
          aria-label={t("map:orbBrainOpen")}
          aria-pressed={selected}
          onClick={onToggle}
          onMouseEnter={() => onHover(true)}
          onMouseLeave={() => onHover(false)}
        >
          <svg className="orb-brain__glyph" viewBox="0 0 600 600" aria-hidden="true">
            <path fill="#D97757" fillRule="evenodd" clipRule="evenodd" d={BRAIN_GLYPH} />
          </svg>
          CLAUDE.md
        </button>
      </div>
    </div>
  );
}
