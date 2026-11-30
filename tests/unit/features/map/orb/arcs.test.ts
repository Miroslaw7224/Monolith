import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ARC_LIFT_RING, ARC_LIFT_SPHERE, arcControl3d } from "@/src/features/map/orb/scene/arcs";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

describe("arcControl3d", () => {
  it("kula: nad środkiem cięciwy, wysokość max(|a|,|b|)·(1 + 0,45·kąt)", () => {
    const c = arcControl3d(v(1, 0, 0), v(0, 1, 0), ARC_LIFT_SPHERE, new THREE.Vector3());
    expect(c.clone().normalize().toArray()).toEqual([
      expect.closeTo(Math.SQRT1_2, 6),
      expect.closeTo(Math.SQRT1_2, 6),
      expect.closeTo(0, 6),
    ]);
    expect(c.length()).toBeCloseTo(1 + 0.45 * (Math.PI / 2), 6);
  });

  it("heksy naprzeciw siebie: łuk w stronę kamery (+z), nie w losowym kierunku", () => {
    const c = arcControl3d(v(1.6, 0, 0), v(-1.6, 0, 0.001), ARC_LIFT_RING, new THREE.Vector3());
    expect(c.z).toBeGreaterThan(0);
    expect(Math.abs(c.x)).toBeLessThan(0.1);
    expect(Math.abs(c.y)).toBeLessThan(0.1);
  });

  it("pierścień: wierzchołek łuku (t = 0,5) nie wychodzi poza 1,25 promienia pierścienia", () => {
    const r = 1.62;
    for (const deg of [30, 90, 150, 179]) {
      const a = (deg * Math.PI) / 180;
      const from = v(r, 0, 0);
      const to = v(r * Math.cos(a), r * Math.sin(a) * 0.3, r * Math.sin(a));
      const c = arcControl3d(from, to, ARC_LIFT_RING, new THREE.Vector3());
      const peak = from.clone().add(to).multiplyScalar(0.25).addScaledVector(c, 0.5);
      expect(peak.length()).toBeLessThanOrEqual(1.25 * r);
    }
  });
});
