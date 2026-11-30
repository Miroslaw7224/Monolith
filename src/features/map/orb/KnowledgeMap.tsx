"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { MapGraphDto } from "@/contexts/bc_map/schemas";
import { useT } from "@/src/i18n/useT";
import { LAYOUTS, type LayoutResult } from "./layouts";
import { makeMockGraph } from "./mockGraph";
import { toOrbGraph } from "./model";
import { OrbScene } from "./scene/OrbScene";
import "./orb.css";

type ApiFetch = (url: string, options?: RequestInit) => Promise<Response>;

export type KnowledgeMapProps = {
  graph: MapGraphDto;
  apiFetch: ApiFetch;
  onOpenProject: (id: string) => void;
  onDisable: () => void;
};

/** `?mapMock=N` (1–5000): graf z generatora zamiast danych z vaulta (O3). */
function mockSize(): number | null {
  const raw = new URLSearchParams(window.location.search).get("mapMock");
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 5000 ? n : null;
}

/** Płaszczyzna zastępcza do czasu układów 2D: rzut kuli na z = 0. */
function flatten(r: LayoutResult): LayoutResult {
  const positions = r.positions.slice();
  for (let i = 2; i < positions.length; i += 3) positions[i] = 0;
  const centers = r.centers.slice();
  for (let i = 2; i < centers.length; i += 3) centers[i] = 0;
  return { positions, centers, radii: r.radii.map(() => 0.2) };
}

export function KnowledgeMap({ graph, onDisable }: KnowledgeMapProps) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  const dto = useMemo(() => {
    const n = mockSize();
    return n === null ? graph : makeMockGraph(n, 1);
  }, [graph]);
  const orb = useMemo(() => toOrbGraph(dto), [dto]);
  const sphere = useMemo(() => LAYOUTS.sphere(orb), [orb]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const labelLayer = labelsRef.current;
    if (!canvas || !labelLayer) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let scene: OrbScene;
    try {
      scene = new OrbScene(canvas, orb, {
        sphere,
        plane: flatten(sphere),
        radius2d: 1,
        bubbles: false,
        labelLayer,
        onLabelClick: (c) => scene.zoomToCluster(c),
        rings: {
          projects: orb.projects.map((p) => ({
            id: p.id,
            label: p.label,
            work: p.owner === "work",
            files: p.files.length,
          })),
          tools: orb.tools.map((tool) => ({ id: tool.id, label: tool.label })),
          skillsLabel: `${t("map:orbSkills")} · ${t("map:orbSoon")}`,
          workLabel: t("map:orbWork"),
        },
        reducedMotion: reduced,
        motion: true,
      });
    } catch {
      setFailed(true);
      return;
    }
    scene.onHover = (x, y) => {
      const hit = scene.pickAt(x, y);
      canvas.style.cursor = hit ? "pointer" : "grab";
      if (hit?.kind === "note") scene.setFocus(hit.index);
      else if (hit?.kind === "hex" && hit.ring === "projects") scene.setFocusHex(hit.id);
      else {
        scene.setFocus(null);
        scene.setFocusHex(null);
      }
    };
    return () => scene.dispose();
    // `t` zmienia się tylko przy zmianie języka; wtedy scena i tak powstaje od nowa przez `orb`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orb, sphere]);

  if (failed) {
    return (
      <div className="orb orb__fallback" role="alert">
        <p>{t("map:orbNoWebgl")}</p>
        <button type="button" onClick={onDisable}>
          {t("map:orbBackToOld")}
        </button>
      </div>
    );
  }

  return (
    <div className="orb">
      <canvas
        ref={canvasRef}
        className="orb__canvas"
        data-state="loading"
        data-testid="orb-canvas"
        aria-label={t("map:orbSceneAria", { notes: orb.ids.length, clusters: orb.clusters.length })}
        role="img"
      />
      <div ref={labelsRef} className="orb__labels" />
    </div>
  );
}
