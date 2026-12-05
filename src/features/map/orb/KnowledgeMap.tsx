"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CatalogDtoSchema } from "@/contexts/bc_arsenal/schemas";
import {
  MapBrainBodyDtoSchema,
  MapNoteDtoSchema,
  RoutinesDtoSchema,
  SkillsUsageDtoSchema,
  type MapGraphDto,
  type RoutinesDto,
  type SkillsUsageDto,
} from "@/contexts/bc_map/schemas";
import { useT } from "@/src/i18n/useT";
import { openExternal } from "@/src/lib/openExternal";
import { CategoryLegend } from "./CategoryLegend";
import { computeDim } from "./dim";
import { NO_FOCUS, effectiveFocus, reduceFocus, type FocusEvent, type FocusState } from "./focus";
import { computeForce, type ForceJob } from "./forceAsync";
import { BrainOverlay } from "./BrainOverlay";
import { SkillRing2d } from "./SkillRing2d";
import { brainNoteIndices } from "./brainLinks";
import { LAYOUTS } from "./layouts";
import { makeMockGraph, mockExcerpt, mockRoutines, mockSkillsUsage } from "./mockGraph";
import { toOrbGraph } from "./model";
import { NotePanel, type Excerpt, type PanelTarget } from "./NotePanel";
import { OrbToolbar, type Layout2d } from "./OrbToolbar";
import { PreviewModal, type PreviewTarget } from "./PreviewModal";
import type { PickResult } from "./picking";
import { OrbScene, type SceneMode } from "./scene/OrbScene";
import { SearchBox } from "./SearchBox";
import { RoutinesView } from "./RoutinesView";
import { SkillsUsageView } from "./SkillsUsageView";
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
  /** Ta sama scena jako stan: nakładka mózgu podpina się pod nią po utworzeniu. */
  const [liveScene, setLiveScene] = useState<OrbScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<SceneMode>("3d");
  const [layout2d, setLayout2d] = useState<Layout2d>("circle");
  const [motion, setMotion] = useState(initialMotion);
  const [isolated, setIsolated] = useState<number | null>(null);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [panel, setPanel] = useState<PanelTarget | null>(null);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  /** Widok „Skille” (użycie z logów) leży na scenie zamiast bocznego panelu. */
  const [skillsView, setSkillsView] = useState(false);
  const [skillsDays, setSkillsDays] = useState<7 | 30>(30);
  const [skillsData, setSkillsData] = useState<SkillsUsageDto | null>(null);
  const [skillsError, setSkillsError] = useState(false);
  /** Widok „Rutyny” (lista automatyzacji): osobny od „Skille”, ale też leży na scenie i wyklucza się ze Skille. */
  const [routinesView, setRoutinesView] = useState(false);
  const [routinesData, setRoutinesData] = useState<RoutinesDto | null>(null);
  const [routinesError, setRoutinesError] = useState(false);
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

  /**
   * Fokus łuków (B15) w refie: hover zmienia go co ruch myszy bez renderu Reacta. Przypięty cel (notatka z panelu,
   * mózg) wraca, gdy kursor zejdzie z innych elementów.
   */
  const focusRef = useRef<FocusState>(NO_FOCUS);
  const [brainPinned, setBrainPinned] = useState(false);
  const dispatchFocus = useCallback((e: FocusEvent) => {
    const next = reduceFocus(focusRef.current, e);
    focusRef.current = next;
    sceneRef.current?.setFocus(effectiveFocus(next));
    setBrainPinned(next.pinned.kind === "brain");
  }, []);
  /** Wyjście z zaznaczenia mózgu (B17): fokus i panel mózgu znikają. */
  const leaveBrain = useCallback(() => {
    if (focusRef.current.pinned.kind !== "brain") return;
    dispatchFocus({ type: "clear" });
    setPanel(null);
  }, [dispatchFocus]);

  const selectNote = useCallback(
    (index: number) => {
      setSkillsView(false);
      setRoutinesView(false);
      setPanel({ kind: "note", index });
      dispatchFocus({ type: "select", target: { kind: "note", index } });
      sceneRef.current?.flyTo(index);
    },
    [dispatchFocus]
  );

  const selectHex = useCallback(
    (id: string, ring: "projects" | "skills") => {
      setSkillsView(false);
      setRoutinesView(false);
      setPanel(ring === "projects" ? { kind: "project", id } : { kind: "skillGroup", id });
      dispatchFocus({ type: "select", target: { kind: "hex", id, ring } });
    },
    [dispatchFocus]
  );

  const [searchReset, setSearchReset] = useState(0);
  /** B16: klik ikony przypina mózg (panel, czysta izolacja i wyszukiwanie, kadr całej mapy) albo go zamyka. */
  const toggleBrain = useCallback(() => {
    dispatchFocus({ type: "toggleBrain" });
    if (focusRef.current.pinned.kind === "brain") {
      setPanel({ kind: "brain" });
      setIsolated(null);
      setSearchReset((k) => k + 1);
      sceneRef.current?.fit();
    } else setPanel(null);
  }, [dispatchFocus]);
  const hoverBrain = useCallback(
    (on: boolean) => dispatchFocus({ type: "hover", target: on ? { kind: "brain" } : null }),
    [dispatchFocus]
  );
  /** P10: hover kropki pierścienia skilli = hover heksu jej kategorii (łuki do projektów). */
  const hoverSkillGroup = useCallback(
    (id: string | null) =>
      dispatchFocus({ type: "hover", target: id ? { kind: "hex", id, ring: "skills" } : null }),
    [dispatchFocus]
  );

  const isolate = useCallback(
    (c: number | null) => {
      leaveBrain();
      setIsolated(c);
      if (c !== null) sceneRef.current?.zoomToCluster(c);
    },
    [leaveBrain]
  );

  const handlePick = useCallback(
    (hit: PickResult) => {
      if (!hit) {
        setPanel(null);
        dispatchFocus({ type: "clear" });
        return;
      }
      if (hit.kind === "note") selectNote(hit.index);
      else if (hit.kind === "hex" && hit.ring !== "tools") selectHex(hit.id, hit.ring);
      else if (hit.kind === "hex" && hit.ring === "tools") {
        /** Zasób na mapie działa jak w karcie Zasoby: klik od razu otwiera stronę. */
        const tool = orb.tools.find((x) => x.id === hit.id);
        if (tool) void openExternal(tool.url);
      } else if (hit.kind === "cluster") {
        // B17: przy zaznaczonym mózgu klik bąbla tylko zamyka mózg.
        if (focusRef.current.pinned.kind === "brain") leaveBrain();
        else isolate(isolated === hit.index ? null : hit.index);
      }
    },
    [dispatchFocus, isolate, isolated, leaveBrain, orb, selectHex, selectNote]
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
    setLiveScene(scene);
    // Nowa scena startuje w 3D z Circle: stan UI wraca do tego samego punktu.
    setMode("3d");
    setLayout2d("circle");
    layout2dRef.current = "circle";
    setPanel(null);
    setIsolated(null);
    focusRef.current = NO_FOCUS;
    setBrainPinned(false);
    excerptCache.current.clear();
    scene.onHover = (x, y) => {
      const hit = scene.pickAt(x, y);
      canvas.style.cursor = hit ? "pointer" : "grab";
      if (hit?.kind === "note") {
        dispatchFocus({ type: "hover", target: { kind: "note", index: hit.index } });
      } else if (hit?.kind === "hex" && hit.ring !== "tools") {
        dispatchFocus({ type: "hover", target: { kind: "hex", id: hit.id, ring: hit.ring } });
      } else dispatchFocus({ type: "hover", target: null });
    };
    scene.onClick = (x, y) => pickRef.current(scene.pickAt(x, y));
    return () => {
      sceneRef.current = null;
      setLiveScene(null);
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
    scene.setDim(
      computeDim(orb.clusterOf, isolated, hitSet, brainPinned ? brainNoteIndices(orb) : null)
    );
    const pulse = new Float32Array(orb.ids.length);
    if (hitSet) for (const i of hitSet) pulse[i] = 1;
    scene.setPulse(pulse);
    scene.setIsolated(isolated);
  }, [brainPinned, hits, isolated, orb]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSkillsView(false);
      setRoutinesView(false);
      setPanel(null);
      dispatchFocus({ type: "clear" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatchFocus]);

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

  /** Statystyki skilli z logów; `refresh` pomija pamięć podręczną serwera. W trybie mock dane zastępcze. */
  const loadSkillsUsage = useCallback(
    (days: 7 | 30, refresh: boolean) => {
      setSkillsError(false);
      if (mock !== null) {
        setSkillsData(mockSkillsUsage(days));
        return;
      }
      apiFetch(`/api/map/skills-usage?days=${days}${refresh ? "&refresh=1" : ""}`)
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          setSkillsData(SkillsUsageDtoSchema.parse(await res.json()));
        })
        .catch(() => setSkillsError(true));
    },
    [apiFetch, mock]
  );

  /** Rutyny z `/api/map/routines`; `refresh` pomija pamięć podręczną serwera. W trybie mock dane zastępcze. */
  const loadRoutines = useCallback(
    (refresh: boolean) => {
      setRoutinesError(false);
      if (mock !== null) {
        setRoutinesData(mockRoutines());
        return;
      }
      apiFetch(`/api/map/routines${refresh ? "?refresh=1" : ""}`)
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          setRoutinesData(RoutinesDtoSchema.parse(await res.json()));
        })
        .catch(() => setRoutinesError(true));
    },
    [apiFetch, mock]
  );

  // „Skille” to trzeci tryb mapy: kropki notatek zapadają się do środka, a po zapadnięciu pętla renderu stoi.
  useEffect(() => {
    liveScene?.setSkillsMode(skillsView || routinesView);
  }, [liveScene, skillsView, routinesView]);

  // Widok Rutyn zostaje zamontowany na czas animacji wyjścia, potem znika.
  const [routinesMounted, setRoutinesMounted] = useState(false);
  useEffect(() => {
    if (routinesView) {
      setRoutinesMounted(true);
      return;
    }
    const id = window.setTimeout(() => setRoutinesMounted(false), 500);
    return () => window.clearTimeout(id);
  }, [routinesView]);

  useEffect(() => {
    if (routinesView) loadRoutines(false);
  }, [routinesView, loadRoutines]);

  // Widok zostaje zamontowany na czas animacji wyjścia (is-leaving), potem znika.
  const [skillsMounted, setSkillsMounted] = useState(false);
  useEffect(() => {
    if (skillsView) {
      setSkillsMounted(true);
      return;
    }
    const id = window.setTimeout(() => setSkillsMounted(false), 500);
    return () => window.clearTimeout(id);
  }, [skillsView]);

  useEffect(() => {
    if (skillsView) loadSkillsUsage(skillsDays, false);
  }, [skillsView, skillsDays, loadSkillsUsage]);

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

  const previewBrain = useCallback(
    () =>
      setPreview({
        title: "CLAUDE.md",
        load: () => {
          if (mock !== null) return Promise.resolve(mockExcerpt("brain"));
          return apiFetch("/api/map/brain").then(async (res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return MapBrainBodyDtoSchema.parse(await res.json()).body;
          });
        },
      }),
    [apiFetch, mock]
  );

  /** Wyszukiwanie to wybór innego celu: zamyka zaznaczenie mózgu (B17). */
  const onHits = useCallback(
    (h: SearchHit[] | null) => {
      if (h !== null) leaveBrain();
      setHits(h);
    },
    [leaveBrain]
  );
  const onFly = useCallback((i: number) => sceneRef.current?.flyTo(i), []);

  if (failed) {
    return (
      <div className="orb orb__fallback" role="alert">
        <p>{t("map:orbNoWebgl")}</p>
      </div>
    );
  }

  return (
    <div
      className={`orb${skillsView ? " orb--skills" : ""}${routinesView ? " orb--routines" : ""}`}
      data-mode={mode}
    >
      <canvas
        ref={canvasRef}
        className="orb__canvas"
        data-state="loading"
        data-testid="orb-canvas"
        aria-label={t("map:orbSceneAria", { notes: orb.ids.length, clusters: orb.clusters.length })}
        role="img"
      />
      <div ref={labelsRef} className="orb__labels" />
      <SkillRing2d
        scene={liveScene}
        groups={orb.skills}
        activeGroup={panel?.kind === "skillGroup" ? panel.id : null}
        dimmed={isolated !== null}
        onHover={hoverSkillGroup}
        onPreview={previewSkill}
      />
      <BrainOverlay
        scene={liveScene}
        brain={orb.brain}
        selected={brainPinned}
        onToggle={toggleBrain}
        onHover={hoverBrain}
      />
      <OrbToolbar
        mode={mode}
        layout2d={layout2d}
        motion={motion}
        onMode={(m) => {
          // Mózg istnieje tylko w 2D: wyjście do 3D zamyka jego zaznaczenie.
          if (m === "3d") leaveBrain();
          setSkillsView(false);
          setRoutinesView(false);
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
        skillsActive={skillsView}
        onSkills={() => {
          dispatchFocus({ type: "clear" });
          setPanel(null);
          setRoutinesView(false);
          setSkillsView(!skillsView);
        }}
        routinesActive={routinesView}
        onRoutines={() => {
          dispatchFocus({ type: "clear" });
          setPanel(null);
          setSkillsView(false);
          setRoutinesView(!routinesView);
        }}
      >
        <div className="orb-tabs" role="group">
          <button
            type="button"
            className={`orb-chip${panel?.kind === "projects" ? " is-active" : ""}`}
            aria-pressed={panel?.kind === "projects"}
            onClick={() => {
              dispatchFocus({ type: "clear" });
              setSkillsView(false);
              setRoutinesView(false);
              setPanel(panel?.kind === "projects" ? null : { kind: "projects" });
            }}
          >
            {t("map:orbProjects")}
          </button>
          <button type="button" className="orb-chip" disabled title={t("map:orbSoon")}>
            {t("map:orbTimeline")} · {t("map:orbSoon")}
          </button>
        </div>
        <SearchBox
          items={searchItems}
          onHits={onHits}
          onFly={onFly}
          onPick={selectNote}
          resetKey={searchReset}
        />
      </OrbToolbar>
      <CategoryLegend clusters={orb.clusters} isolated={isolated} onIsolate={isolate} />
      {skillsMounted ? (
        <SkillsUsageView
          leaving={!skillsView}
          data={skillsData}
          error={skillsError}
          days={skillsDays}
          onDays={(d) => {
            setSkillsData(null);
            setSkillsDays(d);
          }}
          onRefresh={() => loadSkillsUsage(skillsDays, true)}
          onOpenSkill={previewSkill}
        />
      ) : null}
      {routinesMounted ? (
        <RoutinesView
          leaving={!routinesView}
          data={routinesData}
          error={routinesError}
          onRefresh={() => loadRoutines(true)}
        />
      ) : null}
      {panel && !skillsView && !routinesView ? (
        <NotePanel
          target={panel}
          graph={orb}
          loadExcerpt={loadExcerpt}
          onJump={selectNote}
          onSelectProject={(id) => selectHex(id, "projects")}
          onSelectSkillGroup={(id) => selectHex(id, "skills")}
          onPreviewNote={previewNote}
          onPreviewSkill={previewSkill}
          onPreviewBrain={previewBrain}
          onOpenProject={onOpenProject}
          onClose={() => {
            setPanel(null);
            dispatchFocus({ type: "clear" });
          }}
        />
      ) : null}
      {preview ? <PreviewModal target={preview} onClose={() => setPreview(null)} /> : null}
    </div>
  );
}
