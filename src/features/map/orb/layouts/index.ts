import { force2dLayout } from "./force2d";
import { pack2dLayout } from "./pack2d";
import { radialLayout } from "./radial";
import { sphereLayout } from "./sphere";
import type { Layout } from "./types";

/** Rejestr układów: kolejny (np. Rings, Hex) to nowa funkcja `Layout` i wpis tutaj. */
export const LAYOUTS = {
  sphere: sphereLayout,
  circle: pack2dLayout,
  force: force2dLayout,
  rings: radialLayout,
} satisfies Record<string, Layout>;

export type LayoutName = keyof typeof LAYOUTS;
export type { Layout, LayoutResult } from "./types";
