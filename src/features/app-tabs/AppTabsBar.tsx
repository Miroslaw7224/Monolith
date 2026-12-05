import React from "react";
import type { AppDTO } from "@/contexts/bc_apps/schemas";
import { useT } from "@/src/i18n/useT";
import { AppIcon } from "@/src/components/AppIcon";
import { MONOLITH_TAB } from "./tabsState";
import "./app-tabs.css";

type Props = {
  open: AppDTO[];
  active: string;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onShowMonolith: () => void;
};

/** Pasek zakładek nad treścią; bez otwartych aplikacji go nie ma (Monolith wygląda jak dawniej). */
export function AppTabsBar({ open, active, onActivate, onClose, onShowMonolith }: Props) {
  const t = useT();
  if (open.length === 0) return null;
  return (
    <div className="app-tabs" role="tablist" aria-label={t("shell:appTabs.tablistAria")}>
      <button
        type="button"
        role="tab"
        aria-selected={active === MONOLITH_TAB}
        className="app-tabs__tab"
        onClick={onShowMonolith}
      >
        {t("shell:appTabs.monolith")}
      </button>
      {open.map((app) => (
        <div key={app.id} className="app-tabs__group" data-active={active === app.id}>
          <button
            type="button"
            role="tab"
            aria-selected={active === app.id}
            className="app-tabs__tab"
            data-running={app.running ? "true" : "false"}
            onClick={() => onActivate(app.id)}
          >
            <AppIcon icon={app.icon} /> {app.name}
          </button>
          <button
            type="button"
            className="app-tabs__close"
            aria-label={t("shell:appTabs.close", { name: app.name })}
            onClick={(event) => {
              event.stopPropagation();
              onClose(app.id);
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
