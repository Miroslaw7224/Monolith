import React, { useEffect, useState } from "react";
import type { ReminderDTO, RemindersResponseDTO } from "@/contexts/bc_reminders/schemas";
import { useT } from "@/src/i18n/useT";

type ApiFetch = (url: string, options?: RequestInit) => Promise<Response>;

/** Ikona od użytkownika (styl lucide, brak jej w lucide-react 0.546). */
function ReminderIcon() {
  return (
    <svg
      className="kok-reminder__icon"
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 4H7" />
      <path d="m18 16 3 3-3 3" />
      <path d="M3 4v13a2 2 0 0 0 2 2h16" />
      <path d="M7 14h7" />
      <path d="M7 9h12" />
    </svg>
  );
}

/**
 * Żółte paski zaległych przypomnień cyklicznych na górze Kokpitu. Błąd pobrania lub brak zaległych = nic.
 * „Zrobione” zapisuje nowy termin i chowa pasek; błąd zapisu zostawia pasek z komunikatem.
 */
export function RemindersBar({ apiFetch }: { apiFetch: ApiFetch }) {
  const t = useT();
  const [items, setItems] = useState<ReminderDTO[]>([]);
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch("/api/reminders")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data: RemindersResponseDTO) => {
        if (!cancelled) setItems(Array.isArray(data?.reminders) ? data.reminders : []);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [apiFetch]);

  const done = async (id: string) => {
    setSaving(id);
    setFailed(null);
    try {
      const res = await apiFetch(`/api/reminders/${encodeURIComponent(id)}/done`, {
        method: "POST",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setItems((prev) => prev.filter((r) => r.id !== id));
    } catch {
      setFailed(id);
    } finally {
      setSaving(null);
    }
  };

  if (items.length === 0) return null;
  return (
    <div className="kok-reminders">
      {items.map((r) => (
        <div key={r.id} className="kok-reminder" role="status">
          <ReminderIcon />
          <span className="kok-reminder__text">
            <b>{r.name}</b>
            {" · "}
            {r.daysOverdue > 0
              ? t("home:reminders.overdue", { count: r.daysOverdue })
              : t("home:reminders.dueToday")}
            {r.hint ? (
              <>
                {" · "}
                <code>{r.hint}</code>
              </>
            ) : null}
            {failed === r.id ? (
              <>
                {" · "}
                <span className="kok-reminder__error">{t("home:reminders.error")}</span>
              </>
            ) : null}
          </span>
          <button
            type="button"
            className="kok-reminder__done"
            disabled={saving === r.id}
            onClick={() => void done(r.id)}
          >
            {t("home:reminders.done")}
          </button>
        </div>
      ))}
    </div>
  );
}
