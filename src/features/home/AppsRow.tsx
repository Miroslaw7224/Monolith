import React, { useEffect, useState } from "react";
import type { AppDTO, AppsResponseDTO } from "@/contexts/bc_apps/schemas";
import { AppIcon } from "@/src/components/AppIcon";
import { useT } from "@/src/i18n/useT";

type ApiFetch = (url: string, options?: RequestInit) => Promise<Response>;

/** Odstęp między odświeżeniami statusu (tylko przy widocznej karcie przeglądarki). */
export const APPS_REFRESH_MS = 60_000;

/**
 * Rząd „Moje aplikacje” pod datą na Kokpicie. Błąd pobrania lub pusta lista = brak rzędu (bez komunikatu):
 * to dodatek, który nie ma przeszkadzać Kokpitowi. Klik w aplikację otwiera ją w zakładce Monolith (także nieaktywną: zakładka pokaże, jak ją uruchomić).
 */
export function AppsRow({
  apiFetch,
  onOpenApp,
}: {
  apiFetch: ApiFetch;
  onOpenApp?: (app: AppDTO) => void;
}) {
  const t = useT();
  const [apps, setApps] = useState<AppDTO[]>([]);

  useEffect(() => {
    let cancelled = false;
    let latest = 0;
    const load = () => {
      const id = ++latest;
      apiFetch("/api/apps")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((data: AppsResponseDTO) => {
          if (cancelled || id !== latest) return;
          setApps(Array.isArray(data?.apps) ? data.apps : []);
        })
        .catch(() => {
          if (!cancelled && id === latest) setApps([]);
        });
    };
    const reloadIfVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    load();
    const timer = setInterval(reloadIfVisible, APPS_REFRESH_MS);
    document.addEventListener("visibilitychange", reloadIfVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", reloadIfVisible);
    };
  }, [apiFetch]);

  if (apps.length === 0) return null;

  return (
    <div className="kok-apps">
      <span className="kok-apps__label">{t("home:apps.label")}</span>
      {apps.map((app) => (
        <button
          key={app.id}
          type="button"
          className="kok-apps__item"
          data-running={app.running ? "true" : "false"}
          title={app.running ? t("home:apps.openAria", { name: app.name }) : t("home:apps.down")}
          aria-label={t("home:apps.openAria", { name: app.name })}
          onClick={() => onOpenApp?.(app)}
        >
          <AppIcon icon={app.icon} />
          <span className="kok-apps__name">{app.name}</span>
          <i className="kok-apps__dot" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
