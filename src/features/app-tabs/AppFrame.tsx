import React from "react";
import type { AppDTO } from "@/contexts/bc_apps/schemas";
import { useT } from "@/src/i18n/useT";
import "./app-tabs.css";

/**
 * Zawartość zakładki aplikacji. Adres pochodzi wyłącznie z `apps.yaml` (walidowany w `bc_apps`).
 * Bez `allow-top-navigation`, żeby osadzona strona nie podmieniła okna Monolith.
 * Ukryta ramka zostaje w DOM, dzięki czemu przełączanie zakładek nie przeładowuje strony.
 */
export function AppFrame({ app, visible }: { app: AppDTO; visible: boolean }) {
  const t = useT();
  return (
    <div className="app-frame" hidden={!visible}>
      {app.running ? (
        <iframe
          className="app-frame__iframe"
          title={app.name}
          src={app.url}
          allow="clipboard-write"
          sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-popups"
        />
      ) : (
        <div className="app-frame__down">
          <p>{t("shell:appTabs.down", { name: app.name })}</p>
          {app.start ? (
            <p>
              {t("shell:appTabs.startHint")} <code>{app.start}</code>
            </p>
          ) : (
            <p>{t("shell:appTabs.noStart")}</p>
          )}
        </div>
      )}
    </div>
  );
}
