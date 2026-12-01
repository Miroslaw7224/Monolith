import * as THREE from "three";
import type { PickTargets, RingKind } from "../picking";
import { SKILL_RING_2D, hexPositions2d, ringRadii2d, skillDots2d } from "../rings2d";

/** Element pierścienia: projekt, kategoria skilli albo narzędzie (heks z monogramem). */
export type RingItem = {
  id: string;
  label: string;
  /** Projekt etatowy (`owner: work`): przerywany obrys i znaczek. */
  work?: boolean;
  /** Projekt: liczba plików (rozmiar heksu). */
  files?: number;
  /** Kategoria skilli: liczba skilli (pozycja na pierścieniu kropek w 2D). */
  count?: number;
};

export type RingsInput = {
  projects: RingItem[];
  skills: RingItem[];
  tools: RingItem[];
  skillsLabel: string;
  workLabel: string;
};

type RingConfig = { radius: number; tilt: number; speed: number; color: string };

/** Nachylenia, tempa i kierunki pierścieni (§5). */
const RINGS: Record<RingKind, RingConfig> = {
  projects: { radius: 1.45, tilt: (18 * Math.PI) / 180, speed: 0.05, color: "#8fb3ff" },
  skills: { radius: 1.62, tilt: (-12 * Math.PI) / 180, speed: -0.03, color: "#9aa3c7" },
  tools: { radius: 1.75, tilt: (20 * Math.PI) / 180, speed: 0.02, color: "#ffd166" },
};

const TEX_W = 256;
const TEX_H = 168;

/** Monogram: pierwsze litery dwóch pierwszych słów („Gen Podsum AI” → „GP”), jedno słowo → dwie litery. */
export function monogram(label: string): string {
  const words = label
    .replace(/[()]/g, " ")
    .split(/[\s\-_.]+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function hexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const a = Math.PI / 6 + (k * Math.PI) / 3;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Tekstura heksu: poświata, obrys (przerywany dla etatu), monogram i podpis. Rysowane lokalnie, bez sieci. */
function hexTexture(item: RingItem, color: string, workLabel: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const cx = TEX_W / 2;
    const cy = 62;
    ctx.shadowColor = color;
    ctx.shadowBlur = 22;
    hexPath(ctx, cx, cy, 44);
    ctx.fillStyle = "rgba(10, 14, 28, 0.92)";
    ctx.fill();
    ctx.shadowBlur = 12;
    ctx.lineWidth = 4;
    ctx.strokeStyle = color;
    if (item.work) ctx.setLineDash([9, 7]);
    hexPath(ctx, cx, cy, 44);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#f2f5ff";
    ctx.font = "700 30px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(monogram(item.label), cx, cy + 1);
    ctx.font = "600 21px ui-sans-serif, system-ui, sans-serif";
    ctx.fillStyle = "rgba(230, 236, 255, 0.92)";
    const label = item.label.length > 20 ? `${item.label.slice(0, 19)}…` : item.label;
    ctx.fillText(label, cx, 132);
    if (item.work) {
      ctx.font = "600 15px ui-sans-serif, system-ui, sans-serif";
      ctx.fillStyle = color;
      ctx.fillText(workLabel, cx, 156);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function textTexture(text: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.font = "600 26px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(text, 256, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function circle(radius: number, segments = 192): THREE.BufferGeometry {
  const pts = Array.from({ length: segments + 1 }, (_, k) => {
    const a = (k / segments) * Math.PI * 2;
    return new THREE.Vector3(radius * Math.cos(a), 0, radius * Math.sin(a));
  });
  return new THREE.BufferGeometry().setFromPoints(pts);
}

type Hex = {
  item: RingItem;
  kind: RingKind;
  k: number;
  sprite: THREE.Sprite;
  size: number;
  world: THREE.Vector3;
};

type Ring = {
  kind: RingKind;
  cfg: RingConfig;
  phase: number;
  line3d: THREE.Line;
  line2d: THREE.Line;
  hexes: Hex[];
};

/**
 * Trzy pierścienie (O4, O7, O8): w 3D nachylone orbity obracające się w różnych tempach, w 2D płaskie okręgi wokół
 * układu. Heksy to sprite'y (kilkanaście sztuk), pozycja = mix(orbita 3D, okrąg 2D).
 */
export class Rings {
  readonly group = new THREE.Group();
  private readonly rings: Ring[] = [];
  private readonly skillsLabel: THREE.Sprite;
  private readonly disposables: { dispose(): void }[] = [];
  private highlight: string | null = null;
  private appear = 0;
  private mix = 0;
  /** P7: środki łuków kategorii na pierścieniu kropek (promień 1, skalowany w `update`). */
  private readonly skillCenters: Map<string, { x: number; y: number }>;

  constructor(input: RingsInput) {
    this.skillCenters = skillDots2d(
      input.skills.map((s) => ({ id: s.id, count: s.count ?? 0 })),
      1
    ).centers;
    const items: Record<RingKind, RingItem[]> = {
      projects: input.projects,
      skills: input.skills,
      tools: input.tools,
    };
    for (const kind of ["projects", "skills", "tools"] as RingKind[]) {
      const cfg = RINGS[kind];
      const mat3d =
        kind === "skills"
          ? new THREE.LineDashedMaterial({
              color: cfg.color,
              dashSize: 0.05,
              gapSize: 0.05,
              transparent: true,
              opacity: 0.35,
              depthWrite: false,
            })
          : new THREE.LineBasicMaterial({
              color: cfg.color,
              transparent: true,
              opacity: 0.22,
              depthWrite: false,
            });
      const line3d = new THREE.Line(circle(cfg.radius), mat3d);
      if (kind === "skills") line3d.computeLineDistances();
      line3d.matrixAutoUpdate = false;
      const mat2d = mat3d.clone();
      const line2d = new THREE.Line(circle(1), mat2d);
      if (kind === "skills") line2d.computeLineDistances();
      line2d.rotation.x = Math.PI / 2;
      this.group.add(line3d, line2d);
      this.disposables.push(line3d.geometry, mat3d, line2d.geometry, mat2d);

      const hexes = items[kind].map((item, k): Hex => {
        const tex = hexTexture(item, cfg.color, input.workLabel);
        const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
        const sprite = new THREE.Sprite(mat);
        const size = kind === "projects" ? Math.min(0.36, 0.24 + 0.012 * (item.files ?? 0)) : 0.21;
        sprite.renderOrder = 10;
        this.group.add(sprite);
        this.disposables.push(tex, mat);
        return { item, kind, k, sprite, size, world: new THREE.Vector3() };
      });
      this.rings.push({ kind, cfg, phase: 0, line3d, line2d, hexes });
    }

    const skillsTex = textTexture(input.skillsLabel, RINGS.skills.color);
    const skillsMat = new THREE.SpriteMaterial({
      map: skillsTex,
      transparent: true,
      depthWrite: false,
    });
    this.skillsLabel = new THREE.Sprite(skillsMat);
    this.group.add(this.skillsLabel);
    this.disposables.push(skillsTex, skillsMat);
  }

  /** Pojawianie się pierścieni po intro, 0..1. */
  setAppear(v: number): void {
    this.appear = v;
  }

  setHighlight(id: string | null): void {
    this.highlight = id;
  }

  /**
   * Klatka: `rot` = obrót od użytkownika (bez auto-rotacji kuli), `mix` 0 = 3D, 1 = 2D, `radius2d` = promień układu 2D.
   */
  update(dt: number, motion: boolean, rot: THREE.Matrix3, mix: number, radius2d: number): void {
    const rot4 = new THREE.Matrix4().setFromMatrix3(rot);
    const radii2d = ringRadii2d(radius2d);
    const skillR = SKILL_RING_2D * radius2d;
    this.mix = mix;
    const p3 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const a = this.appear;
    const grow = 0.7 + 0.3 * a;
    for (const ring of this.rings) {
      if (motion) ring.phase += ring.cfg.speed * dt;
      const tilt = new THREE.Matrix4().makeRotationX(ring.cfg.tilt);
      const spin = new THREE.Matrix4().makeRotationY(ring.phase);
      const scale = new THREE.Matrix4().makeScale(grow, grow, grow);
      ring.line3d.matrix.copy(rot4).multiply(tilt).multiply(scale);
      const m3 = ring.line3d.material as THREE.LineBasicMaterial;
      m3.opacity = (ring.kind === "skills" ? 0.35 : 0.22) * a * (1 - mix);
      const r2 = radii2d[ring.kind];
      ring.line2d.scale.setScalar(r2);
      const m2 = ring.line2d.material as THREE.LineBasicMaterial;
      // P7: w 2D okrąg skilli zastępuje pierścień kropek (nakładka DOM).
      m2.opacity = ring.kind === "skills" ? 0 : 0.22 * a * mix;

      const flat = hexPositions2d(ring.hexes.length, r2);
      const count = Math.max(1, ring.hexes.length);
      for (const hex of ring.hexes) {
        const ang = (hex.k / count) * Math.PI * 2;
        p3.set(ring.cfg.radius * Math.cos(ang), 0, ring.cfg.radius * Math.sin(ang))
          .applyMatrix4(spin)
          .multiplyScalar(grow)
          .applyMatrix4(tilt)
          .applyMatrix4(rot4);
        const center = ring.kind === "skills" ? this.skillCenters.get(hex.item.id) : undefined;
        if (center) p2.set(center.x * skillR, center.y * skillR, 0);
        else p2.set(flat[hex.k].x, flat[hex.k].y, 0);
        hex.world.copy(p3).lerp(p2, mix);
        hex.sprite.position.copy(hex.world);
        const s = hex.size * (this.highlight === hex.item.id ? 1.25 : 1);
        hex.sprite.scale.set(s * (TEX_W / TEX_H), s, 1);
        // W 3D heks za kulą (z < 0, kamera na +z) jest przygaszony, żeby nie zasłaniał płatów.
        const front = Math.min(1, Math.max(0, (hex.world.z + 0.4) / 0.8));
        hex.sprite.material.opacity =
          a * (0.25 + 0.75 * (front + (1 - front) * mix)) * (ring.kind === "skills" ? 1 - mix : 1);
        hex.sprite.renderOrder = hex.world.z < 0 && mix < 0.5 ? 0 : 10;
      }
      if (ring.kind === "skills") {
        const ang = 0;
        p3.set(ring.cfg.radius * Math.cos(ang), 0, ring.cfg.radius * Math.sin(ang))
          .multiplyScalar(grow)
          .applyMatrix4(tilt)
          .applyMatrix4(rot4);
        p2.set(r2 * Math.cos(-Math.PI / 3), r2 * Math.sin(-Math.PI / 3), 0);
        this.skillsLabel.position.copy(p3).lerp(p2, mix);
        this.skillsLabel.scale.set(0.9, 0.9 / 8, 1);
        this.skillsLabel.material.opacity = 0.8 * a * (1 - mix);
      }
    }
  }

  /** Pozycja heksu w świecie (do łuków), `null` gdy go nie ma. */
  worldPosition(id: string, ring: RingKind = "projects"): THREE.Vector3 | null {
    const hex = this.rings.find((r) => r.kind === ring)?.hexes.find((h) => h.item.id === id);
    return hex ? hex.world : null;
  }

  /** Środki heksów na ekranie do pickingu. */
  screenTargets(
    project: (p: THREE.Vector3, out: THREE.Vector3) => THREE.Vector3,
    pxPerUnitAt: (p: THREE.Vector3) => number
  ): PickTargets["hexes"] {
    if (this.appear < 0.5) return [];
    const out: PickTargets["hexes"] = [];
    const v = new THREE.Vector3();
    for (const ring of this.rings) {
      // P7: w 2D heksy skilli gasną; klik i hover przejmuje pierścień kropek.
      if (ring.kind === "skills" && this.mix > 0.5) continue;
      for (const hex of ring.hexes) {
        project(hex.world, v);
        if (v.z > 1) continue;
        out.push({
          x: v.x,
          y: v.y,
          r: hex.size * 0.5 * pxPerUnitAt(hex.world),
          id: hex.item.id,
          ring: ring.kind,
        });
      }
    }
    return out;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}
