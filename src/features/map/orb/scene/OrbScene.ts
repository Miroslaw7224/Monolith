import * as THREE from "three";
import type { OrbGraph } from "../model";
import { BACKGROUND } from "../palette";
import { createDust } from "./dust";
import { createPoints, type PointsLayer } from "./points";

export type SceneMode = "3d" | "2d";

export type OrbSceneOptions = {
  sphere: Float32Array;
  centers: Float32Array;
  radii: Float32Array;
  plane: Float32Array;
  reducedMotion: boolean;
  motion: boolean;
};

type Tween = {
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
const DIST_3D = 3.4;
const DIST_MIN = 1.6;
const DIST_MAX = 7;

/**
 * Scena nowej mapy (imperatywna, bez Reacta). Jedna kamera perspektywiczna dla obu trybów: w 2D patrzy na płaszczyznę
 * z = 0 na wprost, więc widok jest płaski, a morfologia to tylko uniform `uMix`.
 */
export class OrbScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.01, 200);
  readonly points: PointsLayer;
  private readonly dust: ReturnType<typeof createDust>;
  private readonly rot = new THREE.Matrix3();
  private yaw = 0.4;
  private pitch = 0.25;
  private dist = DIST_3D;
  private pan = new THREE.Vector2();
  private dist2d = 2.8;
  private mode: SceneMode = "3d";
  private motion: boolean;
  private readonly reduced: boolean;
  private tweens: Tween[] = [];
  private raf = 0;
  private last = 0;
  private time = 0;
  private resizeObserver: ResizeObserver;
  private dragging: { x: number; y: number; moved: boolean } | null = null;
  private readonly cleanup: (() => void)[] = [];
  /** Wywoływane po każdej klatce (etykiety, łuki). */
  onFrame: ((scene: OrbScene) => void) | null = null;
  /** Klik bez przeciągania: współrzędne w pikselach płótna. */
  onClick: ((x: number, y: number) => void) | null = null;
  /** Ruch kursora bez przeciągania. */
  onHover: ((x: number, y: number) => void) | null = null;
  /** Pierwsza pełna klatka po intro. */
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
    this.motion = opts.motion && !opts.reducedMotion;
    this.reduced = opts.reducedMotion;

    this.points = createPoints(graph, opts.sphere, opts.plane, pr);
    this.dust = createDust(graph, opts.centers, opts.radii, pr);
    this.scene.add(this.dust.object, this.points.object);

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

  get pixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  /** Rozmiar płótna w pikselach CSS. */
  get size(): { w: number; h: number } {
    return { w: this.canvas.clientWidth, h: this.canvas.clientHeight };
  }

  /** Bieżący obrót kuli (dla pierścieni, etykiet, łuków). */
  get rotation(): THREE.Matrix3 {
    return this.rot;
  }

  get mix(): number {
    return this.points.material.uniforms.uMix.value as number;
  }

  get elapsed(): number {
    return this.time;
  }

  setMotion(on: boolean): void {
    this.motion = on && !this.reduced;
  }

  /** Animacja liczby (albo skok przy ograniczonym ruchu). */
  animate(from: number, to: number, ms: number, apply: (v: number) => void, done?: () => void) {
    if (this.reduced || ms <= 0) {
      apply(to);
      done?.();
      return;
    }
    this.tweens.push({ start: performance.now(), ms, from, to, apply, done });
  }

  private intro(): void {
    const u = this.points.material.uniforms;
    this.animate(
      0,
      1,
      1500,
      (v) => (u.uIntro.value = easeOutCubic(v)),
      () => {
        this.canvas.dataset.state = "ready";
        this.onReady?.();
      }
    );
  }

  /** Projekcja punktu świata na piksele płótna (CSS); `z > 1` = za kamerą. */
  project(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    out.copy(p).project(this.camera);
    const { w, h } = this.size;
    out.set(((out.x + 1) / 2) * w, ((1 - out.y) / 2) * h, out.z);
    return out;
  }

  private resize(): void {
    const parent = this.canvas.parentElement ?? this.canvas;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    this.renderer.setSize(w, h, false);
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
        const scale = (2 * this.dist2d * Math.tan((this.camera.fov * Math.PI) / 360)) / this.size.h;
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
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const f = Math.exp(e.deltaY * 0.0012);
      if (this.mode === "3d") {
        this.dist = Math.max(DIST_MIN, Math.min(DIST_MAX, this.dist * f));
      } else {
        // Zoom wokół kursora: punkt pod kursorem zostaje w miejscu.
        const p = local(e);
        const { w, h } = this.size;
        const half = this.dist2d * Math.tan((this.camera.fov * Math.PI) / 360);
        const wx = this.pan.x + ((p.x / w) * 2 - 1) * half * this.camera.aspect;
        const wy = this.pan.y + (1 - (p.y / h) * 2) * half;
        const next = Math.max(0.3, Math.min(8, this.dist2d * f));
        const k = next / this.dist2d;
        this.pan.set(wx + (this.pan.x - wx) * k, wy + (this.pan.y - wy) * k);
        this.dist2d = next;
      }
    };
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("wheel", wheel, { passive: false });
    this.cleanup.push(() => {
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("wheel", wheel);
    });
  }

  private updateCamera(): void {
    const m = this.mix;
    // 3D: kamera na osi z, kula obraca się przez uRot; 2D: kamera nad płaszczyzną.
    const x = this.pan.x * m;
    const y = this.pan.y * m;
    const z = this.dist + (this.dist2d - this.dist) * m;
    this.camera.position.set(x, y, z);
    this.camera.lookAt(x, y, 0);
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    if (this.motion && !this.dragging && this.mode === "3d") this.yaw += AUTO_SPEED * dt;

    this.tweens = this.tweens.filter((t) => {
      const k = Math.min(1, (now - t.start) / t.ms);
      t.apply(t.from + (t.to - t.from) * k);
      if (k >= 1) t.done?.();
      return k < 1;
    });

    const rot4 = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(this.pitch, this.yaw, 0, "XYZ")
    );
    this.rot.setFromMatrix4(rot4);
    const u = this.points.material.uniforms;
    u.uTime.value = this.time;
    (u.uRot.value as THREE.Matrix3).copy(this.rot);
    const du = this.dust.material.uniforms;
    du.uTime.value = this.time;
    (du.uRot.value as THREE.Matrix3).copy(this.rot);
    du.uAlpha.value = 0.42 * (1 - this.mix);

    this.updateCamera();
    this.onFrame?.(this);
    this.render();
    this.raf = requestAnimationFrame(this.loop);
  };

  /** Rysowanie klatki (podmieniane przez postprocessing). */
  protected render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    for (const f of this.cleanup) f();
    this.points.dispose();
    this.dust.dispose();
    this.renderer.dispose();
  }
}
