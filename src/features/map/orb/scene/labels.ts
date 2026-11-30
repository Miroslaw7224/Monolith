import * as THREE from "three";
import type { OrbGraph } from "../model";

/**
 * Etykiety płatów jako DOM (kilkanaście elementów, nie per węzeł). 3D: zakotwiczone nad środkiem płatu, skalowane
 * z odległością, gasną, gdy płat jest po drugiej stronie kuli. 2D: w środku bąbla, ukryte, gdy bąbel jest mały.
 */
export class ClusterLabels {
  private readonly els: HTMLButtonElement[];

  constructor(
    private readonly layer: HTMLElement,
    g: OrbGraph,
    onClick: (cluster: number) => void
  ) {
    this.els = g.clusters.map((c, i) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "orb-label";
      el.style.setProperty("--c", c.color);
      el.textContent = c.label;
      el.dataset.cluster = String(i);
      el.addEventListener("click", () => onClick(i));
      layer.appendChild(el);
      return el;
    });
  }

  update(
    centers3: Float32Array,
    centers2: Float32Array,
    radii2: Float32Array,
    rot: THREE.Matrix3,
    mix: number,
    project: (p: THREE.Vector3, out: THREE.Vector3) => THREE.Vector3,
    camera: THREE.Camera,
    pxPerUnitAt: (p: THREE.Vector3) => number,
    isolated: number | null
  ): void {
    const p3 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    this.els.forEach((el, c) => {
      p3.set(centers3[c * 3], centers3[c * 3 + 1], centers3[c * 3 + 2]).applyMatrix3(rot);
      const facing = Math.min(1, Math.max(0, (p3.z - 0.05) * 4));
      p3.multiplyScalar(1.1);
      p2.set(centers2[c * 3], centers2[c * 3 + 1], 0);
      p.copy(p3).lerp(p2, mix);
      project(p, s);
      const bubblePx = radii2[c] * pxPerUnitAt(p2);
      const visible2 = bubblePx >= 24 ? 1 : 0;
      let opacity = facing * (1 - mix) + visible2 * mix;
      if (isolated !== null && isolated !== c) opacity *= 0.25;
      const scale = Math.min(
        1.3,
        Math.max(0.7, 4.4 / Math.max(0.5, camera.position.distanceTo(p)))
      );
      el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%) scale(${scale})`;
      el.style.opacity = opacity.toFixed(3);
      el.style.pointerEvents = opacity > 0.4 ? "auto" : "none";
      el.tabIndex = opacity > 0.4 ? 0 : -1;
    });
  }

  dispose(): void {
    for (const el of this.els) el.remove();
    this.layer.replaceChildren();
  }
}
