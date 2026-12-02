import React, { useEffect, useState } from "react";
import type { AppDTO, AppsResponseDTO } from "@/contexts/bc_apps/schemas";
import { useT } from "@/src/i18n/useT";
import "./app-tabs.css";

type ApiFetch = (url: string, options?: RequestInit) => Promise<Response>;

/** Co ile sprawdzamy, czy port aplikacji już słucha, i jak długo czekamy (90 s). */
export const START_POLL_MS = 2000;
export const START_TIMEOUT_MS = 90_000;

type Phase =
  | { kind: "idle" }
  | { kind: "starting" }
  | { kind: "failed"; lines: string[] }
  | { kind: "timeout" };

type Props = {
  app: AppDTO;
  visible: boolean;
  apiFetch: ApiFetch;
  onRefresh: (app: AppDTO) => void;
};

/**
 * Zawartość zakładki aplikacji. Adres pochodzi wyłącznie z `apps.yaml` (walidowany w `bc_apps`).
 * Bez `allow-top-navigation`, żeby osadzona strona nie podmieniła okna Monolith.
 * Ukryta ramka zostaje w DOM, dzięki czemu przełączanie zakładek nie przeładowuje strony.
 * Nieuruchomiona aplikacja pokazuje komendę i przycisk „Uruchom”; serwer dostaje tylko `id` aplikacji.
 */
export function AppFrame({ app, visible, apiFetch, onRefresh }: Props) {
  const t = useT();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  useEffect(() => {
    if (phase.kind !== "starting") return;
    let cancelled = false;
    let ticks = 0;
    const timer = setInterval(() => {
      ticks += 1;
      apiFetch("/api/apps")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((data: AppsResponseDTO) => {
          if (cancelled) return;
          const current = data.apps.find((a) => a.id === app.id);
          if (current?.running) {
            onRefresh(current);
          } else if (current?.launchError && !current.starting) {
            setPhase({ kind: "failed", lines: current.launchError });
          } else if (ticks * START_POLL_MS >= START_TIMEOUT_MS) {
            setPhase({ kind: "timeout" });
          }
        })
        .catch(() => {
          if (!cancelled && ticks * START_POLL_MS >= START_TIMEOUT_MS)
            setPhase({ kind: "timeout" });
        });
    }, START_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [phase.kind, app.id, apiFetch, onRefresh]);

  const start = async () => {
    setPhase({ kind: "starting" });
    try {
      const res = await apiFetch("/api/apps/" + encodeURIComponent(app.id) + "/start", {
        method: "POST",
      });
      const body = (await res.json()) as Partial<AppDTO> & { error?: string };
      if (!res.ok) {
        setPhase({ kind: "failed", lines: [body.error ?? `HTTP ${res.status}`] });
      } else {
        // Migawka zakładki dostaje `startedByMonolith: true` od razu: zamknięcie zakładki w trakcie startu też zatrzyma serwer.
        onRefresh(body as AppDTO);
      }
    } catch (err) {
      setPhase({ kind: "failed", lines: [err instanceof Error ? err.message : String(err)] });
    }
  };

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
            <>
              <p>
                {t("shell:appTabs.startHint")} <code>{app.start}</code>
              </p>
              {app.dir ? (
                <p>
                  {t("shell:appTabs.dirLabel")} <code>{app.dir}</code>
                </p>
              ) : null}
            </>
          ) : (
            <p>{t("shell:appTabs.noStart")}</p>
          )}
          {app.start && !app.canStart ? <p>{t("shell:appTabs.cannotStart")}</p> : null}
          {app.canStart ? (
            <button
              type="button"
              className="app-frame__run"
              disabled={phase.kind === "starting"}
              onClick={() => void start()}
            >
              {phase.kind === "starting" ? t("shell:appTabs.starting") : t("shell:appTabs.run")}
            </button>
          ) : null}
          {phase.kind === "failed" ? (
            <div role="alert">
              <p>{t("shell:appTabs.failed")}</p>
              <pre className="app-frame__log">{phase.lines.join("\n")}</pre>
            </div>
          ) : null}
          {phase.kind === "timeout" ? <p role="alert">{t("shell:appTabs.timeout")}</p> : null}
        </div>
      )}
    </div>
  );
}
