import React from "react";
import type { AppDTO } from "@/contexts/bc_apps/schemas";
import { AppFrame } from "./AppFrame";
import { AppTabsBar } from "./AppTabsBar";
import { MONOLITH_TAB, type TabsState } from "./tabsState";

type ApiFetch = (url: string, options?: RequestInit) => Promise<Response>;

type Props = {
  tabs: TabsState;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onShowMonolith: () => void;
  onRefresh: (app: AppDTO) => void;
  apiFetch: ApiFetch;
  /** Dotychczasowa treść Monolith: ukrywana, ale nie odmontowywana, gdy aktywna jest zakładka aplikacji. */
  children: React.ReactNode;
};

/** Kolumna obok paska kart: pasek zakładek, treść Monolith i po jednej ramce na otwartą aplikację. */
export function AppShellTabs({
  tabs,
  onActivate,
  onClose,
  onShowMonolith,
  onRefresh,
  apiFetch,
  children,
}: Props) {
  const monolithActive = tabs.active === MONOLITH_TAB;
  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col">
      <AppTabsBar
        open={tabs.open}
        active={tabs.active}
        onActivate={onActivate}
        onClose={onClose}
        onShowMonolith={onShowMonolith}
      />
      <div
        className="app-shell__monolith flex flex-1 min-w-0 min-h-0"
        hidden={!monolithActive}
        data-testid="monolith-pane"
      >
        {children}
      </div>
      {tabs.open.map((app) => (
        <AppFrame
          key={app.id}
          app={app}
          visible={tabs.active === app.id}
          apiFetch={apiFetch}
          onRefresh={onRefresh}
        />
      ))}
    </div>
  );
}
