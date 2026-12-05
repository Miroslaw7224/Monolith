import * as THREE from "three";
import { BRAIN_ARC_BRIGHTNESS, brainArcTargets } from "../brainLinks";
import type { Focus } from "../focus";
import { lerpSkillSlots, skillGroupCenters } from "../layouts/skills";
import type { LayoutResult, SkillSlots } from "../layouts/types";
import type { OrbGraph } from "../model";
import { BACKGROUND } from "../palette";
import { pick, type PickResult, type PickTargets, type RingKind } from "../picking";
import { groupArcs, projectSkillArcs } from "../skillArcs";
import { Arcs, type ArcTarget } from "./arcs";
import { createAtmosphere } from "./atmosphere";
import { createBubbles } from "./bubbles";
import { createDust } from "./dust";
import { ClusterLabels } from "./labels";
import { createPoints, type PointsLayer } from "./points";
import { createPost } from "./post";
import { Rings, type RingsInput } from "./rings";
import { createStarfield } from "./starfield";

export type SceneMode = "3d" | "2d";

export type OrbSceneOptions = {
  sphere: LayoutResult;
  plane: LayoutResult;
  /** Promień układu 2D (pierścienie 2D, dopasowanie widoku). */
  radius2d: number;
  /** Czy układ 2D ma bąble kategorii (Circle) do pickingu. */
  bubbles: boolean;
  rings: RingsInput;
  labelLayer: HTMLElement;
  onLabelClick: (cluster: number) => void;
  reducedMotion: boolean;
  motion: boolean;
};

type Tween = {
  /** Animacje z tym samym kluczem zastępują się (bez dwóch tweenów piszących do tej samej wartości). */
  key: string;
  start: number;
  ms: number;
  from: number;
  to: number;
  apply: (v: number) => void;
  done?: () => void;
};

export const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

const AUTO_SPEED = 0.08;
const PITCH_LIMIT = 1.2;
const FLY_PITCH = 0.6;
const DIST_3D = 4.4;
const DIST_MIN = 1.6;
const DIST_MAX = 7;
const HALF_FOV_TAN = Math.tan((45 * Math.PI) / 360);
const PROJECT_ARC = new THREE.Color("#8fb3ff");
const SKILL_ARC = new THREE.Color("#9aa3c7");

/** Najbliższy kąt równoważny `target` względem `from` (bez obrotu o pełne koło). */
function nearestAngle(from: number, target: number): number {
  const d = ((((target - from) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return from + d;
}

/**
 * Scena nowej mapy (imperatywna, bez Reacta). Jedna kamera perspektywiczna dla obu trybów: w 2D patrzy na płaszczyznę
 * z = 0 na wprost, więc widok jest płaski, a morfologia 2D↔3D to tylko uniform `uMix`.
 */
export class OrbScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.01, 200);
  readonly points: PointsLayer;
  readonly rings: Rings;
  private readonly dust: ReturnType<typeof createDust>;
  private readonly stars = createStarfield();
  private readonly atmosphere = createAtmosphere();
  private readonly arcs = new Arcs();
  private readonly bubbleLayer: ReturnType<typeof createBubbles>;
  private bubblesFrom = 0;
  private bubblesTo = 0;
  private readonly labels: ClusterLabels;
  private post: ReturnType<typeof createPost> | null = null;
  private readonly rot = new THREE.Matrix3();
  private readonly userRot = new THREE.Matrix3();
  private yaw = 0.4;
  private autoYaw = 0;
  private pitch = 0.18;
  private dist = DIST_3D;
  private readonly pan = new THREE.Vector2();
  private dist2d = 2.8;
  private mode: SceneMode = "3d";
  private motion: boolean;
  private readonly reduced: boolean;
  private tweens: Tween[] = [];
  private raf = 0;
  private paused = false;
  /** Widok „Skille” (0 = mapa, 1 = kropki zapadnięte) i jego docelowy stan. */
  private skillsMix = 0;
  private skillsOn = false;
  private skillsWasActive = false;
  private last = 0;
  private time = 0;
  private readonly resizeObserver: ResizeObserver;
  private dragging: { x: number; y: number; moved: boolean } | null = null;
  private readonly cleanup: (() => void)[] = [];
  private readonly sphereCenters: Float32Array;
  private centers2From: Float32Array;
  private centers2To: Float32Array;
  private radii2From: Float32Array;
  private radii2To: Float32Array;
  private readonly centers2Now: Float32Array;
  private readonly radii2Now: Float32Array;
  private radius2d: number;
  private bubbles: boolean;
  /** Miejsca kropek skilli: przejście między układami 2D jak notatki (`uTween`). */
  private skillsFrom: SkillSlots | null;
  private skillsTo: SkillSlots | null;
  private skillsNow: SkillSlots | null = null;
  private focus: Focus = { kind: "none" };
  private isolated: number | null = null;
  /** Klik bez przeciągania: współrzędne w pikselach płótna. */
  onClick: ((x: number, y: number) => void) | null = null;
  /** Ruch kursora bez przeciągania. */
  onHover: ((x: number, y: number) => void) | null = null;
  /** Po każdej klatce (nakładki DOM czytają wtedy `mix` i projekcję środka). */
  private readonly frameListeners = new Set<() => void>();
  /** Koniec intro (płótno dostaje `data-state="ready"`). */
  onReady: (() => void) | null = null;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly graph: OrbGraph,
    opts: OrbSceneOptions
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      stencil: false,
      depth: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(pr);
    this.renderer.setClearColor(new THREE.Color(BACKGROUND), 1);
    // Tło przez `scene.background`: sam `clearColor` przy EffectComposer dawał szare tło (potok liniowy).
    this.scene.background = new THREE.Color(BACKGROUND);
    this.motion = opts.motion && !opts.reducedMotion;
    this.reduced = opts.reducedMotion;

    this.sphereCenters = opts.sphere.centers;
    this.centers2From = opts.plane.centers.slice();
    this.centers2To = opts.plane.centers.slice();
    this.radii2From = opts.plane.radii.slice();
    this.radii2To = opts.plane.radii.slice();
    this.centers2Now = opts.plane.centers.slice();
    this.radii2Now = opts.plane.radii.slice();
    this.radius2d = opts.radius2d;
    this.bubbles = opts.bubbles;
    this.skillsFrom = this.skillsTo = opts.plane.skills ?? null;

    this.bubblesFrom = this.bubblesTo = opts.bubbles ? 1 : 0;
    this.points = createPoints(
      graph,
      opts.sphere.positions,
      opts.plane.positions,
      opts.plane.nodeRadii ?? new Float32Array(graph.ids.length).fill(0.01),
      pr
    );
    this.bubbleLayer = createBubbles(graph);
    this.dust = createDust(graph, opts.sphere.centers, opts.sphere.radii, pr);
    this.rings = new Rings(opts.rings);
    this.labels = new ClusterLabels(opts.labelLayer, graph, opts.onLabelClick);
    this.scene.add(
      this.stars.object,
      this.atmosphere.object,
      this.bubbleLayer.object,
      this.dust.object,
      this.points.object,
      this.arcs.object,
      this.rings.group
    );
    try {
      this.post = createPost(this.renderer, this.scene, this.camera);
    } catch {
      this.post = null; // bez postprocessingu scena działa dalej, tylko bez bloomu
    }

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement ?? canvas);
    this.resize();
    this.bindPointer();

    this.intro();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  get currentMode(): SceneMode {
    return this.mode;
  }

  /** Rozmiar płótna w pikselach CSS. */
  get size(): { w: number; h: number } {
    return { w: this.canvas.clientWidth, h: this.canvas.clientHeight };
  }

  get mix(): number {
    return this.points.material.uniforms.uMix.value as number;
  }

  /** Ruch na żądanie użytkownika działa także przy `prefers-reduced-motion` (system wyłącza go tylko na starcie). */
  setMotion(on: boolean): void {
    this.motion = on;
  }

  /** Animacja liczby (albo skok przy ograniczonym ruchu). */
  animate(
    key: string,
    from: number,
    to: number,
    ms: number,
    apply: (v: number) => void,
    done?: () => void
  ) {
    this.tweens = this.tweens.filter((t) => t.key !== key);
    if (this.reduced || ms <= 0) {
      apply(to);
      done?.();
      return;
    }
    this.tweens.push({ key, start: performance.now(), ms, from, to, apply, done });
  }

  private intro(): void {
    const u = this.points.material.uniforms;
    this.animate(
      "intro",
      0,
      1,
      1500,
      (v) => (u.uIntro.value = easeOutCubic(v)),
      () =>
        this.animate(
          "rings",
          0,
          1,
          600,
          (v) => this.rings.setAppear(easeOutCubic(v)),
          () => {
            this.canvas.dataset.state = "ready";
            this.onReady?.();
          }
        )
    );
  }

  /** O12: morfologia 3D ↔ 2D w 1200 ms. */
  setMode(mode: SceneMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    const u = this.points.material.uniforms;
    const from = u.uMix.value as number;
    const to = mode === "2d" ? 1 : 0;
    if (mode === "2d") this.fit();
    this.animate("mix", 0, 1, 1200, (v) => (u.uMix.value = from + (to - from) * easeInOutCubic(v)));
  }

  /** Nowy układ 2D z animowanym przejściem 600 ms (O12). */
  setLayout2d(layout: LayoutResult, radius2d: number, bubbles: boolean, disk = true): void {
    const u = this.points.material.uniforms;
    const t = u.uTween.value as number;
    for (let k = 0; k < this.centers2From.length; k += 1) {
      this.centers2From[k] += (this.centers2To[k] - this.centers2From[k]) * t;
    }
    for (let k = 0; k < this.radii2From.length; k += 1) {
      this.radii2From[k] += (this.radii2To[k] - this.radii2From[k]) * t;
    }
    this.centers2To = layout.centers.slice();
    this.radii2To = layout.radii.slice();
    if (layout.skills) {
      this.skillsFrom = this.skillsNow ?? layout.skills;
      this.skillsTo = layout.skills;
    }
    this.points.setTarget2d(
      layout.positions,
      layout.nodeRadii ?? new Float32Array(this.graph.ids.length).fill(0.01)
    );
    const d0 = u.uDisk.value as number;
    const d1 = disk ? 1 : 0;
    this.bubblesFrom = this.bubblesFrom + (this.bubblesTo - this.bubblesFrom) * t;
    this.bubblesTo = bubbles ? 1 : 0;
    this.bubbles = bubbles;
    const r0 = this.radius2d;
    this.animate("tween2d", 0, 1, 600, (v) => {
      const e = easeInOutCubic(v);
      u.uTween.value = e;
      u.uDisk.value = d0 + (d1 - d0) * e;
      this.radius2d = r0 + (radius2d - r0) * e;
    });
  }

  setDim(dim: Float32Array): void {
    this.points.setDim(dim);
  }

  setPulse(pulse: Float32Array): void {
    this.points.setPulse(pulse);
  }

  setIsolated(cluster: number | null): void {
    this.isolated = cluster;
  }

  /** Cel, którego połączenia pokazują łuki (B15): notatka, heks projektu/kategorii skilli albo mózg. */
  setFocus(f: Focus): void {
    this.focus = f;
    this.rings.setHighlight(f.kind === "hex" ? f.id : null);
  }

  /** Kamera do węzła: w 3D obrót kuli tak, by węzeł był z przodu; w 2D przesunięcie i zbliżenie. */
  flyTo(index: number): void {
    if (this.mode === "3d") {
      const s = this.graph.ids.length > index ? index : 0;
      const p = new THREE.Vector3();
      const sph = (this.points.object.geometry.getAttribute("aSphere") as THREE.BufferAttribute)
        .array as Float32Array;
      p.set(sph[s * 3], sph[s * 3 + 1], sph[s * 3 + 2]);
      this.rotateToFront(p, 3.8);
    } else {
      const v = new THREE.Vector3();
      this.points.positionOf(index, v);
      this.panTo(v.x, v.y, 1.2);
    }
  }

  /** Zbliżenie do płatu/bąbla kategorii. */
  zoomToCluster(c: number): void {
    if (this.mode === "3d") {
      const p = new THREE.Vector3(
        this.sphereCenters[c * 3],
        this.sphereCenters[c * 3 + 1],
        this.sphereCenters[c * 3 + 2]
      );
      this.rotateToFront(p, 4.1);
    } else {
      const r = Math.max(0.15, this.radii2Now[c]);
      this.panTo(this.centers2Now[c * 3], this.centers2Now[c * 3 + 1], (r * 1.5) / HALF_FOV_TAN);
    }
  }

  /** „Dopasuj”: cała kula z pierścieniami albo cały układ 2D z pierścieniami. */
  fit(): void {
    if (this.mode === "3d") {
      const d0 = this.dist;
      this.animate(
        "camera3d",
        0,
        1,
        600,
        (v) => (this.dist = d0 + (DIST_3D - d0) * easeInOutCubic(v))
      );
    } else {
      const fitR = this.radius2d * 1.72;
      const aspect = Math.min(1, this.camera.aspect);
      this.panTo(0, 0, fitR / (HALF_FOV_TAN * aspect));
    }
  }

  private rotateToFront(p: THREE.Vector3, dist: number): void {
    const yawTotal = Math.atan2(-p.x, p.z);
    const zr = Math.hypot(p.x, p.z);
    // Przelot nie przechyla kuli mocniej niż ±0,6 rad: pierścienie zostają czytelne, punkt i tak jest z przodu.
    const pitch = Math.max(-FLY_PITCH, Math.min(FLY_PITCH, Math.atan2(p.y, zr)));
    const y0 = this.yaw;
    const y1 = nearestAngle(this.yaw + this.autoYaw, yawTotal) - this.autoYaw;
    const p0 = this.pitch;
    const d0 = this.dist;
    this.animate("camera3d", 0, 1, 800, (v) => {
      const e = easeInOutCubic(v);
      this.yaw = y0 + (y1 - y0) * e;
      this.pitch = p0 + (pitch - p0) * e;
      this.dist = d0 + (dist - d0) * e;
    });
  }

  private panTo(x: number, y: number, dist: number): void {
    const x0 = this.pan.x;
    const y0 = this.pan.y;
    const d0 = this.dist2d;
    const d1 = Math.max(0.3, Math.min(12, dist));
    this.animate("camera2d", 0, 1, 800, (v) => {
      const e = easeInOutCubic(v);
      this.pan.set(x0 + (x - x0) * e, y0 + (y - y0) * e);
      this.dist2d = d0 + (d1 - d0) * e;
    });
  }

  /** B13: promień okręgu liści mózgu w pikselach: 0,22 promienia układu 2D, co najmniej poza ikoną (72 px). */
  /** Średnica ikony mózgu w px: w Rings skaluje się z mapą (średnica = promień pierwszego rzędu skilli), inaczej 64. */
  brainIconPx(): number {
    if (!this.skillsNow || this.skillsNow.disk) return 64;
    const inner = this.skillsNow.radius * this.pxPerUnitAt(new THREE.Vector3());
    return Math.min(96, Math.max(28, inner));
  }

  brainLeafRadiusPx(): number {
    const ppu = this.pxPerUnitAt(new THREE.Vector3());
    const r = Math.max(0.22 * this.radius2d * ppu, 72);
    // Rings: liście wewnątrz pierścienia skilli, ale poza ikoną (44 px).
    const ring = this.skillsNow && !this.skillsNow.disk ? this.skillsNow.radius * ppu : Infinity;
    return Math.min(r, Math.max(44, ring - 16));
  }

  /** Słuchacz po każdej klatce (nakładki DOM); zwraca wypisanie. */
  addFrameListener(fn: () => void): () => void {
    this.frameListeners.add(fn);
    return () => {
      this.frameListeners.delete(fn);
    };
  }

  /** Bieżące miejsca kropek skilli w świecie 2D (w trakcie przejścia między układami: pośrednie); `null` = brak skilli. */
  skillSlots(): SkillSlots | null {
    return this.skillsNow;
  }

  /** Projekcja punktu świata na piksele płótna (CSS); `z > 1` = za kamerą. */
  project(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    out.copy(p).project(this.camera);
    const { w, h } = this.size;
    out.set(((out.x + 1) / 2) * w, ((1 - out.y) / 2) * h, out.z);
    return out;
  }

  /** Ile pikseli ekranu ma jednostka świata w odległości punktu `p` od kamery. */
  pxPerUnitAt(p: THREE.Vector3): number {
    const d = Math.max(0.01, this.camera.position.distanceTo(p));
    return this.size.h / (2 * d * HALF_FOV_TAN);
  }

  /** Cele trafienia w bieżącej klatce. W 3D tylna półkula kuli nie jest klikalna. */
  targets(): PickTargets {
    const project = (p: THREE.Vector3, out: THREE.Vector3) => this.project(p, out);
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const points: PickTargets["points"] = [];
    const in3d = this.mix < 0.5;
    for (let i = 0; i < this.graph.ids.length; i += 1) {
      this.points.positionOf(i, v);
      if (in3d && v.z < -0.1) continue;
      project(v, s);
      if (s.z > 1) continue;
      points.push({ x: s.x, y: s.y, i, z: s.z });
    }
    const bubbles: PickTargets["bubbles"] = [];
    if (!in3d && this.bubbles) {
      for (let c = 0; c < this.radii2Now.length; c += 1) {
        v.set(this.centers2Now[c * 3], this.centers2Now[c * 3 + 1], 0);
        project(v, s);
        bubbles.push({ x: s.x, y: s.y, r: this.radii2Now[c] * this.pxPerUnitAt(v), cluster: c });
      }
    }
    return {
      points,
      hexes: this.rings.screenTargets(project, (p) => this.pxPerUnitAt(p)),
      bubbles,
    };
  }

  pickAt(x: number, y: number): PickResult {
    return pick(this.targets(), x, y);
  }

  private resize(): void {
    const parent = this.canvas.parentElement ?? this.canvas;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    this.renderer.setSize(w, h, false);
    this.post?.setSize(w, h);
    this.points.material.uniforms.uViewportH.value = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private bindPointer(): void {
    const c = this.canvas;
    const local = (e: PointerEvent | WheelEvent) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId);
      this.dragging = { x: e.clientX, y: e.clientY, moved: false };
    };
    const move = (e: PointerEvent) => {
      const d = this.dragging;
      if (!d) {
        const p = local(e);
        this.onHover?.(p.x, p.y);
        return;
      }
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
      d.x = e.clientX;
      d.y = e.clientY;
      if (this.mode === "3d") {
        this.yaw += dx * 0.006;
        this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch + dy * 0.006));
      } else {
        const scale = (2 * this.dist2d * HALF_FOV_TAN) / this.size.h;
        this.pan.x -= dx * scale;
        this.pan.y += dy * scale;
      }
    };
    const up = (e: PointerEvent) => {
      const d = this.dragging;
      this.dragging = null;
      if (c.hasPointerCapture(e.pointerId)) c.releasePointerCapture(e.pointerId);
      if (d && !d.moved) {
        const p = local(e);
        this.onClick?.(p.x, p.y);
      }
    };
    /** Gest przerwany przez system: bez kliknięcia, ale przeciąganie musi się skończyć. */
    const cancel = (e: PointerEvent) => {
      this.dragging = null;
      if (c.hasPointerCapture(e.pointerId)) c.releasePointerCapture(e.pointerId);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const f = Math.exp(e.deltaY * 0.0012);
      if (this.mode === "3d") {
        this.dist = Math.max(DIST_MIN, Math.min(DIST_MAX, this.dist * f));
      } else {
        // Zoom wokół kursora: punkt pod kursorem zostaje w miejscu.
        const p = local(e);
        const { w, h } = this.size;
        const half = this.dist2d * HALF_FOV_TAN;
        const wx = this.pan.x + ((p.x / w) * 2 - 1) * half * this.camera.aspect;
        const wy = this.pan.y + (1 - (p.y / h) * 2) * half;
        const next = Math.max(0.3, Math.min(12, this.dist2d * f));
        const k = next / this.dist2d;
        this.pan.set(wx + (this.pan.x - wx) * k, wy + (this.pan.y - wy) * k);
        this.dist2d = next;
      }
    };
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", cancel);
    c.addEventListener("wheel", wheel, { passive: false });
    this.cleanup.push(() => {
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", cancel);
      c.removeEventListener("wheel", wheel);
    });
  }

  private updateCamera(): void {
    const m = this.mix;
    const x = this.pan.x * m;
    const y = this.pan.y * m;
    const z = this.dist + (this.dist2d - this.dist) * m;
    this.camera.position.set(x, y, z);
    this.camera.lookAt(x, y, 0);
    this.camera.updateMatrixWorld();
  }

  private updateArcs(): void {
    const mix = this.mix;
    const targets: ArcTarget[] = [];
    let from: THREE.Vector3 | null = null;
    const f = this.focus;
    if (f.kind === "note") {
      from = this.points.positionOf(f.index, new THREE.Vector3());
      const c = this.graph.clusters[this.graph.clusterOf[f.index]];
      const color = new THREE.Color(c?.color ?? "#ffffff");
      for (const j of this.graph.neighbors[f.index]) {
        targets.push({ pos: this.points.positionOf(j, new THREE.Vector3()), color });
      }
      for (const pid of this.graph.nodeProjects[f.index]) {
        const hex = this.rings.worldPosition(pid);
        if (hex) targets.push({ pos: hex.clone(), color: PROJECT_ARC });
      }
    } else if (f.kind === "hex") {
      const hex = this.rings.worldPosition(f.id, f.ring);
      if (hex) {
        from = hex.clone();
        // Blending addytywny: ciemniejszy kolor = słabszy łuk (waga skilli, S4).
        if (f.ring === "skills") {
          for (const a of groupArcs(this.graph.skills, f.id)) {
            const to = this.rings.worldPosition(a.id, "projects");
            if (to)
              targets.push({
                pos: to.clone(),
                color: PROJECT_ARC.clone().multiplyScalar(a.brightness),
                ring: true,
              });
          }
        } else {
          this.graph.nodeProjects.forEach((ps, i) => {
            if (!ps.includes(f.id)) return;
            const c = this.graph.clusters[this.graph.clusterOf[i]];
            targets.push({
              pos: this.points.positionOf(i, new THREE.Vector3()),
              color: new THREE.Color(c?.color ?? "#ffffff"),
            });
          });
          for (const a of projectSkillArcs(this.graph.skills, f.id)) {
            const to = this.rings.worldPosition(a.id, "skills");
            if (to)
              targets.push({
                pos: to.clone(),
                color: SKILL_ARC.clone().multiplyScalar(a.brightness),
                ring: true,
              });
          }
        }
      }
    } else if (f.kind === "brain" && mix > 0.99) {
      // B14: łuki ze środka tylko w 2D (ikona mózgu istnieje tylko tam).
      from = new THREE.Vector3();
      for (const t of brainArcTargets(this.graph)) {
        if (t.kind === "hex") {
          const to = this.rings.worldPosition(t.id, t.ring);
          const base = t.ring === "skills" ? SKILL_ARC : PROJECT_ARC;
          if (to)
            targets.push({
              pos: to.clone(),
              color: base.clone().multiplyScalar(BRAIN_ARC_BRIGHTNESS),
              center: true,
            });
        } else {
          const c = this.graph.clusters[this.graph.clusterOf[t.index]];
          targets.push({
            pos: this.points.positionOf(t.index, new THREE.Vector3()),
            color: new THREE.Color(c?.color ?? "#ffffff").multiplyScalar(BRAIN_ARC_BRIGHTNESS),
            center: true,
          });
        }
      }
    }
    this.arcs.set(from, targets, mix, this.time);
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    if (this.motion && !this.dragging && this.mode === "3d") this.autoYaw += AUTO_SPEED * dt;

    // `done` może dodać kolejną animację, więc wołamy je dopiero po podmianie listy.
    const finished: Tween[] = [];
    this.tweens = this.tweens.filter((t) => {
      const k = Math.min(1, (now - t.start) / t.ms);
      t.apply(t.from + (t.to - t.from) * k);
      if (k >= 1) finished.push(t);
      return k < 1;
    });
    for (const t of finished) t.done?.();

    this.rot.setFromMatrix4(
      new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(this.pitch, this.yaw + this.autoYaw, 0, "XYZ")
      )
    );
    this.userRot.setFromMatrix4(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, "XYZ"))
    );
    const mix = this.mix;
    const sk = this.skillsMix;
    const u = this.points.material.uniforms;
    u.uTime.value = this.time;
    u.uSkills.value = sk;
    (u.uRot.value as THREE.Matrix3).copy(this.rot);
    const du = this.dust.material.uniforms;
    du.uTime.value = this.time;
    (du.uRot.value as THREE.Matrix3).copy(this.rot);
    du.uAlpha.value = 0.42 * (1 - mix) * (1 - sk);
    this.atmosphere.setAlpha((1 - mix) * (u.uIntro.value as number) * (1 - sk));
    // Pierścienie gasną razem z kropkami; poza widokiem Skille nie dotykamy ich animacji pojawiania się.
    if (sk > 0 || this.skillsWasActive) {
      this.rings.setAppear(1 - sk);
      this.skillsWasActive = sk > 0;
    }
    this.stars.update(this.yaw + this.autoYaw, this.pitch);

    const tw = u.uTween.value as number;
    for (let k = 0; k < this.centers2Now.length; k += 1) {
      this.centers2Now[k] = this.centers2From[k] + (this.centers2To[k] - this.centers2From[k]) * tw;
    }
    for (let k = 0; k < this.radii2Now.length; k += 1) {
      this.radii2Now[k] = this.radii2From[k] + (this.radii2To[k] - this.radii2From[k]) * tw;
    }

    this.bubbleLayer.update(
      this.centers2Now,
      this.radii2Now,
      mix * (this.bubblesFrom + (this.bubblesTo - this.bubblesFrom) * tw) * (1 - sk)
    );
    this.skillsNow =
      this.skillsFrom && this.skillsTo ? lerpSkillSlots(this.skillsFrom, this.skillsTo, tw) : null;
    this.rings.update(
      dt,
      this.motion,
      this.userRot,
      mix,
      this.radius2d,
      this.skillsNow ? skillGroupCenters(this.graph.skills, this.skillsNow) : null
    );
    this.updateCamera();
    this.updateArcs();
    this.labels.update(
      this.sphereCenters,
      this.centers2Now,
      this.radii2Now,
      this.rot,
      mix,
      (p, out) => this.project(p, out),
      this.camera,
      (p) => this.pxPerUnitAt(p),
      this.isolated
    );
    for (const fn of this.frameListeners) fn();
    if (this.post) this.post.render(dt);
    else this.renderer.render(this.scene, this.camera);
    // Po domknięciu widoku Skille (done tweenu) pętla stoi; ostatnia klatka została właśnie narysowana.
    if (!this.paused) this.raf = requestAnimationFrame(this.loop);
  };

  /**
   * Widok „Skille” jako trzeci tryb mapy (obok 3D i 2D): kropki notatek zapadają się do środka i gasną w 1200 ms,
   * a koła skilli (DOM) wyrastają z tego miejsca. Po zapadnięciu pętla renderu stoi (bez bloomu w tle).
   */
  setSkillsMode(on: boolean): void {
    if (on === this.skillsOn) return;
    this.skillsOn = on;
    this.canvas.dataset.skills = on ? "on" : "off";
    if (!on && this.paused) {
      this.paused = false;
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.loop);
    }
    const from = this.skillsMix;
    const to = on ? 1 : 0;
    this.animate(
      "skills",
      0,
      1,
      1200,
      (v) => (this.skillsMix = from + (to - from) * easeInOutCubic(v)),
      () => {
        if (!this.skillsOn) return;
        this.paused = true;
        cancelAnimationFrame(this.raf);
      }
    );
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    for (const f of this.cleanup) f();
    this.points.dispose();
    this.dust.dispose();
    this.rings.dispose();
    this.stars.dispose();
    this.atmosphere.dispose();
    this.arcs.dispose();
    this.bubbleLayer.dispose();
    this.labels.dispose();
    this.post?.dispose();
    this.renderer.dispose();
  }
}
