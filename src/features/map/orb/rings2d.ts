/** Promienie pierścieni w 2D (O6): wokół układu o promieniu `r`. */
export function ringRadii2d(r: number): { projects: number; skills: number; tools: number } {
  return { projects: 1.15 * r, skills: 1.28 * r, tools: 1.4 * r };
}

/** `count` heksów równo na okręgu `radius`: pierwszy na górze (+y), dalej zgodnie z ruchem wskazówek. */
export function hexPositions2d(count: number, radius: number): { x: number; y: number }[] {
  return Array.from({ length: count }, (_, k) => {
    const a = Math.PI / 2 - (k * 2 * Math.PI) / count;
    return { x: radius * Math.cos(a), y: radius * Math.sin(a) };
  });
}
