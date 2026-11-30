import { sphereLayout } from "./sphere";
import type { Layout } from "./types";

/** Rejestr układów: kolejny (np. Rings, Hex) to nowa funkcja `Layout` i wpis tutaj. */
export const LAYOUTS = {
  sphere: sphereLayout,
} satisfies Record<string, Layout>;

export type LayoutName = keyof typeof LAYOUTS;
export type { Layout, LayoutResult } from "./types";
