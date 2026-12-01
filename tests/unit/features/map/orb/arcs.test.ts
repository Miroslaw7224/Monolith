import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  RING_BEND,
  arcControlCenter,
  arcControlRing,
  arcControlSphere,
} from "@/src/features/map/orb/scene/arcs";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Punkty kwadratowej krzywej Béziera. */
function curve(a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] {
  return Array.from({ length: 41 }, (_, s) => {
    const u = s / 40;
    const w = 1 - u;
    return a
      .clone()
      .multiplyScalar(w * w)
      .addScaledVector(c, 2 * w * u)
      .addScaledVector(b, u * u);
  });
}

describe("arcControlSphere", () => {
  it("nad środkiem cięciwy, wysokość max(|a|,|b|)·(1 + 0,45·kąt)", () => {
    const c = arcControlSphere(v(1, 0, 0), v(0, 1, 0), new THREE.Vector3());
    expect(c.x).toBeCloseTo(c.y, 6);
    expect(c.z).toBeCloseTo(0, 6);
    expect(c.length()).toBeCloseTo(1 + 0.45 * (Math.PI / 2), 6);
  });
});

describe("arcControlRing", () => {
  it("środek cięciwy przesunięty od środka kuli o RING_BEND·|cięciwa|", () => {
    const a = v(1.6, 0, 0);
    const b = v(0, 0, 1.6);
    const c = arcControlRing(a, b, new THREE.Vector3());
    const mid = v(0.8, 0, 0.8);
    expect(c.distanceTo(mid)).toBeCloseTo(RING_BEND * a.distanceTo(b), 6);
    expect(c.length()).toBeGreaterThan(mid.length());
  });

  it("heksy naprzeciw siebie: wygięcie w płaszczyźnie ekranu (z ≈ 0), prostopadle do cięciwy", () => {
    const c = arcControlRing(v(1.6, 0, 0), v(-1.6, 0, 0), new THREE.Vector3());
    expect(c.z).toBeCloseTo(0, 6);
    expect(Math.abs(c.y)).toBeCloseTo(RING_BEND * 3.2, 6);
  });

  it("łuk nie wychodzi dalej od środka ani bliżej kamery niż o 0,35 poza końce, przy dowolnym obrocie", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * Math.PI * 2;
    for (let r = 0; r < 200; r += 1) {
      const rot = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rnd(), rnd(), rnd()));
      const a = v(1.62 * Math.cos(rnd()), 0, 1.62 * Math.sin(rnd())).applyMatrix4(rot);
      const b = v(1.45 * Math.cos(rnd()), 0.2, 1.45 * Math.sin(rnd())).applyMatrix4(rot);
      const pts = curve(a, arcControlRing(a, b, new THREE.Vector3()), b);
      const maxR = Math.max(...pts.map((p) => p.length()));
      const maxZ = Math.max(...pts.map((p) => p.z));
      expect(maxR).toBeLessThanOrEqual(Math.max(a.length(), b.length()) + 0.35);
      expect(maxZ).toBeLessThanOrEqual(Math.max(a.z, b.z) + 0.35);
    }
  });
});

describe("arcControlCenter", () => {
  it("łuk ze środka do heksu: skończony punkt odsunięty od połowy odcinka", () => {
    const to = v(1.15, 0, 0);
    const c = arcControlCenter(to, new THREE.Vector3());
    expect([c.x, c.y, c.z].every(Number.isFinite)).toBe(true);
    expect(c.distanceTo(to.clone().multiplyScalar(0.5))).toBeCloseTo(RING_BEND * 1.15, 5);
  });

  it("cel w środku: (0,0,0)", () => {
    expect(arcControlCenter(v(0, 0, 0), new THREE.Vector3()).toArray()).toEqual([0, 0, 0]);
  });
});
