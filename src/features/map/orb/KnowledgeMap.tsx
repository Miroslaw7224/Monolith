"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CatalogDtoSchema } from "@/contexts/bc_arsenal/schemas";
import { MapNoteDtoSchema, type MapGraphDto } from "@/contexts/bc_map/schemas";
import { useT } from "@/src/i18n/useT";
import { openExternal } from "@/src/lib/openExternal";
import { CategoryLegend } from "./CategoryLegend";
import { computeDim } from "./dim";
import { computeForce, type ForceJob } from "./forceAsync";
import { LAYOUTS } from "./layouts";
import { makeMockGraph, mockExcerpt } from "./mockGraph";
import { toOrbGraph } from "./model";
import { NotePanel, type Excerpt, type PanelTarget } from "./NotePanel";
import { OrbToolbar, type Layout2d } from "./OrbToolbar";
import { PreviewModal, type PreviewTarget } from "./PreviewModal";
import type { PickResult } from "./picking";
import { OrbScene, type SceneMode } from "./scene/OrbScene";
import { SearchBox } from "./SearchBox";
import type { SearchHit } from "./search";
import "./orb.css";

type ApiFetch = (url: string, options?: RequestInit) => Promise<Response>;

export type KnowledgeMapProps = {
  graph: MapGraphDto;
  apiFetch: ApiFetch;
  onOpenProject: (id: string) => void;
};

const MOTION_KEY = "monolith.map.motion";

/** `?mapMock=N` (1–5000): graf z generatora zamiast danych z vaulta (O3); `&mapBrain=1` dokłada mózg. */
function mockSize(): number | null {
  const raw = new URLSearchParams(window.location.search).get("mapMock");
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 5000 ? n : null;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** O11: ruch domyślnie włączony; `prefers-reduced-motion` wyłącza go na starcie; wybór pamiętany. */
function initialMotion(): boolean {
  try {
    const saved = window.localStorage.getItem(MOTION_KEY);
    if (saved !== null) return saved === "1";
  } catch {
    // brak localStorage
  }
  return !prefersReducedMotion();
}

export function KnowledgeMap({ graph, apiFetch, onOpenProject }: KnowledgeMapProps) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<OrbScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<SceneMode>("3d");
  const [layout2d, setLayout2d] = useState<Layout2d>("circle");
  const [motion, setMotion] = useState(initialMotion);
  const [isolated, setIsolated] = useState<number | null>(null);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [panel, setPanel] = useState<PanelTarget | null>(null);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const forceRef = useRef<(ForceJob & { orb: unknown }) | null>(null);
  /** Bieżący wybór układu 2D: spóźniony wynik workera nie nadpisze powrotu do Circle. */
  const layout2dRef = useRef<Layout2d>("circle");
  const excerptCache = useRef(new Map<string, Promise<Excerpt>>());
  /** Treści skilli z katalogu Arsenału: jedno zapytanie na sesję mapy (slug → body). */
  const skillBodies = useRef<Promise<Map<string, string>> | null>(null);

  const mock = useMemo(() => mockSize(), []);
  const dto = useMemo(
    () =>
      mock === null
        ? graph
        : makeMockGraph(mock, 1, {
            brain: new URLSearchParams(window.location.search).get("mapBrain") === "1",
          }),
    [graph, mock]
  );
  const orb = useMemo(() => toOrbGraph(dto), [dto]);
  const layouts = useMemo(
    () => ({ sphere: LAYOUTS.sphere(orb), circle: LAYOUTS.circle(orb), rings: LAYOUTS.rings(orb) }),
    [orb]
  );
  const searchItems = useMemo(
    () => orb.ids.map((id, i) => ({ i, id, label: orb.labels[i] })),
    [orb]
  );

  /** Zaznaczony węzeł zostaje źródłem łuków, gdy kursor zejdzie z innych punktów. */
  const pinned = panel?.kind === "note" ? panel.index : null;
  const pinnedRef = useRef<number | null>(null);
  pinnedRef.current = pinned;

  const selectNote = useCallback((index: number) => {
    setPanel({ kind: "note", index });
    sceneRef.current?.setFocus(index);
    sceneRef.current?.flyTo(index);
  }, []);

  const isolate = useCallback((c: number | null) => {
    setIsolated(c);
    if (c !== null) sceneRef.current?.zoomToCluster(c);
  }, []);

  const handlePick = useCallback(
    (hit: PickResult) => {
      if (!hit) {
        setPanel(null);
        sceneRef.current?.setFocus(null);
        return;
      }
      if (hit.kind === "note") selectNote(hit.index);
      else if (hit.kind === "hex" && hit.ring === "projects") {
        setPanel({ kind: "project", id: hit.id });
        sceneRef.current?.setFocusHex(hit.id);
      } else if (hit.kind === "hex" && hit.ring === "skills") {
        setPanel({ kind: "skillGroup", id: hit.id });
        sceneRef.current?.setFocusHex(hit.id, "skills");
      } else if (hit.kind === "hex" && hit.ring === "tools") {
        /** Zasób na mapie działa jak w karcie Zasoby: klik od razu otwiera stronę. */
        const tool = orb.tools.find((x) => x.id === hit.id);
        if (tool) void openExternal(tool.url);
      } else if (hit.kind === "cluster") isolate(isolated === hit.index ? null : hit.index);
    },
    [isolate, isolated, orb, selectNote]
  );
  const pickRef = useRef(handlePick);
  pickRef.current = handlePick;
  /** Klik etykiety płatu na scenie = klik w legendzie (§6.2). */
  const labelClickRef = useRef((c: number) => isolate(isolated === c ? null : c));
  labelClickRef.current = (c: number) => isolate(isolated === c ? null : c);

  useEffect(() => {
    const canvas = canvasRef.current;
    const labelLayer = labelsRef.current;
    if (!canvas || !labelLayer) return;
    let scene: OrbScene;
    try {
      scene = new OrbScene(canvas, orb, {
        sphere: layouts.sphere,
        plane: layouts.circle,
        radius2d: 1,
        bubbles: true,
        labelLayer,
        onLabelClick: (c) => labelClickRef.current(c),
        rings: {
          projects: orb.projects.map((p) => ({
            id: p.id,
            label: p.label,
            work: p.owner === "work",
            files: p.files.length,
          })),
          skills: orb.skills.map((g) => ({ id: g.id, label: g.label })),
          tools: orb.tools.map((tool) => ({ id: tool.id, label: tool.label })),
          skillsLabel: t("map:orbSkills"),
          workLabel: t("map:orbWork"),
        },
        reducedMotion: prefersReducedMotion(),
        motion: initialMotion(),
      });
    } catch {
      setFailed(true);
      return;
    }
    sceneRef.current = scene;
    // Nowa scena startuje w 3D z Circle: stan UI wraca do tego samego punktu.
    setMode("3d");
    setLayout2d("circle");
    layout2dRef.current = "circle";
    setPanel(null);
    setIsolated(null);
    excerptCache.current.clear();
    scene.onHover = (x, y) => {
      const hit = scene.pickAt(x, y);
      canvas.style.cursor = hit ? "pointer" : "grab";
      if (hit?.kind === "note") scene.setFocus(hit.index);
      else if (hit?.kind === "hex" && hit.ring !== "tools") scene.setFocusHex(hit.id, hit.ring);
      else {
        scene.setFocusHex(null);
        scene.setFocus(pinnedRef.current);
      }
    };
    scene.onClick = (x, y) => pickRef.current(scene.pickAt(x, y));
    return () => {
      sceneRef.current = null;
      forceRef.current?.cancel();
      forceRef.current = null;
      scene.dispose();
    };
    // `t` zmienia się tylko przy zmianie języka; wtedy scena i tak powstaje od nowa przez `orb`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orb, layouts]);

  // Jasność i puls węzłów z izolacji kategorii i trafień wyszukiwania.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const hitSet = hits === null ? null : new Set(hits.map((h) => h.i));
    scene.setDim(computeDim(orb.clusterOf, isolated, hitSet));
    const pulse = new Float32Array(orb.ids.length);
    if (hitSet) for (const i of hitSet) pulse[i] = 1;
    scene.setPulse(pulse);
    scene.setIsolated(isolated);
  }, [hits, isolated, orb]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setPanel(null);
      sceneRef.current?.setFocus(null);
      sceneRef.current?.setFocusHex(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadExcerpt = useCallback(
    (id: string): Promise<Excerpt> => {
      if (mock !== null) {
        const text = mockExcerpt(id);
        return Promise.resolve({ excerpt: text, body: text });
      }
      const cached = excerptCache.current.get(id);
      if (cached) return cached;
      const p = apiFetch(`/api/map/note?id=${encodeURIComponent(id)}`)
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const dto = MapNoteDtoSchema.parse(await res.json());
          return {
            excerpt: dto.excerpt ?? null,
            body: dto.body,
            ...(dto.hidden ? { hidden: dto.hidden } : {}),
          };
        })
        .catch((err) => {
          excerptCache.current.delete(id);
          throw err;
        });
      excerptCache.current.set(id, p);
      return p;
    },
    [apiFetch, mock]
  );

  const loadSkillBody = useCallback(
    (slug: string): Promise<string | null> => {
      if (skillBodies.current === null) {
        skillBodies.current = apiFetch("/api/arsenal")
          .then(async (res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const catalog = CatalogDtoSchema.parse(await res.json());
            return new Map(
              catalog.entries.flatMap((e) =>
                e.kind === "skill" ? [[e.slug, e.body] as const] : []
              )
            );
          })
          .catch((err) => {
            skillBodies.current = null;
            throw err;
          });
      }
      return skillBodies.current.then((m) => m.get(slug) ?? "");
    },
    [apiFetch]
  );

  const previewNote = useCallback(
    (id: string, title: string) =>
      setPreview({
        title,
        load: () => loadExcerpt(id).then((x) => (x.hidden ? null : (x.body ?? ""))),
      }),
    [loadExcerpt]
  );
  const previewSkill = useCallback(
    (slug: string, name: string) => setPreview({ title: name, load: () => loadSkillBody(slug) }),
    [loadSkillBody]
  );

  const onHits = useCallback((h: SearchHit[] | null) => setHits(h), []);
  const onFly = useCallback((i: number) => sceneRef.current?.flyTo(i), []);

  if (failed) {
    return (
      <div className="orb orb__fallback" role="alert">
        <p>{t("map:orbNoWebgl")}</p>
      </div>
    );
  }

  return (
    <div className="orb" data-mode={mode}>
      <canvas
        ref={canvasRef}
        className="orb__canvas"
        data-state="loading"
        data-testid="orb-canvas"
        aria-label={t("map:orbSceneAria", { notes: orb.ids.length, clusters: orb.clusters.length })}
        role="img"
      />
      <div ref={labelsRef} className="orb__labels" />
      <OrbToolbar
        mode={mode}
        layout2d={layout2d}
        motion={motion}
        onMode={(m) => {
          setMode(m);
          sceneRef.current?.setMode(m);
        }}
        onLayout2d={(l) => {
          setLayout2d(l);
          layout2dRef.current = l;
          if (l === "circle") {
            sceneRef.current?.setLayout2d(layouts.circle, 1, true);
            return;
          }
          if (l === "rings") {
            sceneRef.current?.setLayout2d(layouts.rings, 1, false, false);
            return;
          }
          // Force liczy się raz na graf, przy pierwszym wyborze (worker).
          if (forceRef.current?.orb !== orb) {
            forceRef.current?.cancel();
            forceRef.current = { orb, ...computeForce(orb) };
          }
          void forceRef.current.result.then((r) => {
            if (
              sceneRef.current &&
              forceRef.current?.orb === orb &&
              layout2dRef.current === "force"
            ) {
              sceneRef.current.setLayout2d(r, 1, false);
            }
          });
        }}
        onMotion={(on) => {
          setMotion(on);
          sceneRef.current?.setMotion(on);
          try {
            window.localStorage.setItem(MOTION_KEY, on ? "1" : "0");
          } catch {
            // brak localStorage
          }
        }}
        onFit={() => sceneRef.current?.fit()}
      >
        <div className="orb-tabs" role="group">
          <button
            type="button"
            className={`orb-chip${panel?.kind === "projects" ? " is-active" : ""}`}
            aria-pressed={panel?.kind === "projects"}
            onClick={() => setPanel(panel?.kind === "projects" ? null : { kind: "projects" })}
          >
            {t("map:orbProjects")}
          </button>
          <button
            type="button"
            className={`orb-chip${panel?.kind === "skills" ? " is-active" : ""}`}
            aria-pressed={panel?.kind === "skills"}
            onClick={() => setPanel(panel?.kind === "skills" ? null : { kind: "skills" })}
          >
            {t("map:orbSkills")}
          </button>
          <button type="button" className="orb-chip" disabled title={t("map:orbSoon")}>
            {t("map:orbTimeline")} · {t("map:orbSoon")}
          </button>
        </div>
        <SearchBox items={searchItems} onHits={onHits} onFly={onFly} onPick={selectNote} />
      </OrbToolbar>
      <CategoryLegend clusters={orb.clusters} isolated={isolated} onIsolate={isolate} />
      {panel ? (
        <NotePanel
          target={panel}
          graph={orb}
          loadExcerpt={loadExcerpt}
          onJump={selectNote}
          onSelectProject={(id) => {
            setPanel({ kind: "project", id });
            sceneRef.current?.setFocusHex(id);
          }}
          onSelectSkillGroup={(id) => {
            setPanel({ kind: "skillGroup", id });
            sceneRef.current?.setFocusHex(id, "skills");
          }}
          onPreviewNote={previewNote}
          onPreviewSkill={previewSkill}
          onOpenProject={onOpenProject}
          onClose={() => {
            setPanel(null);
            sceneRef.current?.setFocus(null);
            sceneRef.current?.setFocusHex(null);
          }}
        />
      ) : null}
      {preview ? <PreviewModal target={preview} onClose={() => setPreview(null)} /> : null}
    </div>
  );
}
