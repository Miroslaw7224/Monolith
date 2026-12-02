import type { AppDTO } from "@/contexts/bc_apps/schemas";

/** Id stałej zakładki z dotychczasowym interfejsem Monolith. */
export const MONOLITH_TAB = "monolith";

/** `open`: migawki aplikacji w kolejności otwarcia; `active`: `MONOLITH_TAB` albo `id` aplikacji. */
export type TabsState = { open: AppDTO[]; active: string };

export type TabsAction =
  | { type: "open"; app: AppDTO }
  | { type: "close"; id: string }
  | { type: "activate"; id: string }
  | { type: "refresh"; app: AppDTO }
  | { type: "showMonolith" };

export const initialTabs: TabsState = { open: [], active: MONOLITH_TAB };

export function tabsReducer(state: TabsState, action: TabsAction): TabsState {
  switch (action.type) {
    case "open": {
      const exists = state.open.some((a) => a.id === action.app.id);
      const open = exists
        ? state.open.map((a) => (a.id === action.app.id ? action.app : a))
        : [...state.open, action.app];
      return { open, active: action.app.id };
    }
    case "close": {
      const index = state.open.findIndex((a) => a.id === action.id);
      if (index === -1) return state;
      const open = state.open.filter((a) => a.id !== action.id);
      if (state.active !== action.id) return { open, active: state.active };
      return { open, active: index > 0 ? state.open[index - 1].id : MONOLITH_TAB };
    }
    case "activate":
      return state.open.some((a) => a.id === action.id) ? { ...state, active: action.id } : state;
    case "refresh":
      return state.open.some((a) => a.id === action.app.id)
        ? { ...state, open: state.open.map((a) => (a.id === action.app.id ? action.app : a)) }
        : state;
    case "showMonolith":
      return state.active === MONOLITH_TAB ? state : { ...state, active: MONOLITH_TAB };
  }
}
