import type { OrbGraph } from "../model";

/** Wynik układu: xyz na węzeł (w 2D z = 0), środki płatów/bąbli (xyz na klaster) i ich promienie. */
export type LayoutResult = {
  positions: Float32Array;
  centers: Float32Array;
  /** 3D: promień kątowy czapy (rad); 2D: promień bąbla. */
  radii: Float32Array;
  /** 2D: promień bąbla notatki (Circle liczy, Force przejmuje). */
  nodeRadii?: Float32Array;
  /**
   * 2D: miejsca kropek skilli (kolejność kategorii i skilli, bez pustych kategorii). Circle/Force: bąbel jak kategoria;
   * Rings: pierścień wokół mózgu. Brak = układ bez skilli (3D, graf bez skilli).
   */
  skills?: SkillSlots;
};

export type SkillSlots = {
  /** xyz na skill (z = 0). */
  positions: Float32Array;
  /** Promień kropki na skill (jak `nodeRadii` notatek). */
  radii: Float32Array;
  /** Środek i promień bąbla skilli; `bubble = false` w Rings (pierścień, bez bąbla). */
  center: [number, number];
  radius: number;
  bubble: boolean;
  /** Kropka jak notatka w danym układzie: krążek z jaśniejszym brzegiem (Circle, Force) albo ostra kropka (Rings). */
  disk: boolean;
  /** Pozycja etykiety „Skille”. */
  label: [number, number];
};

/** Układ to czysta funkcja: nowy układ = nowa funkcja + wpis w `layouts/index.ts`. */
export type Layout = (g: OrbGraph) => LayoutResult;
