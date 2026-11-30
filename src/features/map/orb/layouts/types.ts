import type { OrbGraph } from "../model";

/** Wynik układu: xyz na węzeł (w 2D z = 0), środki płatów/bąbli (xyz na klaster) i ich promienie. */
export type LayoutResult = {
  positions: Float32Array;
  centers: Float32Array;
  /** 3D: promień kątowy czapy (rad); 2D: promień bąbla. */
  radii: Float32Array;
  /** 2D: promień bąbla notatki (Circle liczy, Force przejmuje). */
  nodeRadii?: Float32Array;
};

/** Układ to czysta funkcja: nowy układ = nowa funkcja + wpis w `layouts/index.ts`. */
export type Layout = (g: OrbGraph) => LayoutResult;
