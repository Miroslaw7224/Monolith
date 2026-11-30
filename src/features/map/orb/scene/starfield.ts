import * as THREE from "three";
import { rng } from "../random";

/** Pole gwiazd na odległej sferze; paralaksa = obrót o ułamek obrotu kuli. */
export function createStarfield(count = 1800) {
  const rand = rng(42);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const z = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - z * z);
    const r = 30 + rand() * 30;
    pos.set([s * Math.cos(a) * r, z * r, s * Math.sin(a) * r], i * 3);
    const b = 0.35 + rand() * 0.5;
    const blue = rand() < 0.3 ? 1 : 0.85;
    col.set([b * 0.85, b * 0.9, b * blue], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const material = new THREE.PointsMaterial({
    size: 1.4,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const object = new THREE.Points(geo, material);
  object.frustumCulled = false;
  return {
    object,
    /** Paralaksa: gwiazdy obracają się wolniej niż kula. */
    update(yaw: number, pitch: number) {
      object.rotation.set(pitch * 0.2, yaw * 0.2, 0);
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}
