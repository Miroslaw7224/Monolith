import { useCallback, useEffect, useReducer } from "react";
import type { AppDTO } from "@/contexts/bc_apps/schemas";
import { initialTabs, tabsReducer } from "./tabsState";

/** `navKey`: identyfikuje bieżący widok Monolith. Zakładki aplikacji tylko w pamięci: po zamknięciu Monolith start zawsze od samego Kokpitu. */
export function useAppTabs(navKey: string) {
  const [tabs, dispatch] = useReducer(tabsReducer, initialTabs);
  const openApp = useCallback((app: AppDTO) => dispatch({ type: "open", app }), []);
  const closeTab = useCallback((id: string) => dispatch({ type: "close", id }), []);
  const activate = useCallback((id: string) => dispatch({ type: "activate", id }), []);
  const refreshApp = useCallback((app: AppDTO) => dispatch({ type: "refresh", app }), []);
  const showMonolith = useCallback(() => dispatch({ type: "showMonolith" }), []);
  // Każda zmiana widoku (karta, tryb, zakładka planowania, także z paska mobilnego) wraca do Monolith.
  useEffect(() => {
    dispatch({ type: "showMonolith" });
  }, [navKey]);
  return { tabs, openApp, closeTab, activate, showMonolith, refreshApp };
}
