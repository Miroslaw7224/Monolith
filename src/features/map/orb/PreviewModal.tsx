"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { markdownToHtml } from "@/lib/markdown/html-markdown";
import { useT } from "@/src/i18n/useT";

/** Co pokazać w modalu: tytuł i leniwe wczytanie treści markdown (`null` = treść ukryta). */
export type PreviewTarget = { title: string; load: () => Promise<string | null> };

type BodyState =
  | { status: "loading" }
  | { status: "ok"; body: string | null }
  | { status: "error" };

/** Podgląd pełnej treści notatki albo skilla z mapy: tylko odczyt, Esc / tło / przycisk zamyka. */
export function PreviewModal({ target, onClose }: { target: PreviewTarget; onClose: () => void }) {
  const t = useT();
  const [state, setState] = useState<BodyState>({ status: "loading" });
  const closeRef = useRef<HTMLButtonElement>(null);
  const { load } = target;

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    load().then(
      (body) => !cancelled && setState({ status: "ok", body }),
      () => !cancelled && setState({ status: "error" })
    );
    return () => {
      cancelled = true;
    };
  }, [load]);

  useEffect(() => closeRef.current?.focus(), []);

  // `html: false` w markdown-it: surowy HTML ze źródła jest escapowany, więc wstawienie jest bezpieczne.
  const html = useMemo(
    () => (state.status === "ok" && state.body !== null ? markdownToHtml(state.body) : ""),
    [state]
  );

  return (
    <div
      className="orb-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="orb-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="orb-modal-title"
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          // Esc zamyka tylko modal, panel mapy pod spodem zostaje.
          e.stopPropagation();
          onClose();
        }}
      >
        <div className="orb-modal__head">
          <h2 id="orb-modal-title" className="orb-modal__title">
            {target.title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            className="orb-panel__close orb-modal__close"
            aria-label={t("map:orbClose")}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="orb-modal__body" aria-live="polite">
          {state.status === "loading" ? (
            <p>{t("map:orbPreviewLoading")}</p>
          ) : state.status === "error" ? (
            <p>{t("map:orbPreviewFailed")}</p>
          ) : state.body === null ? (
            <p>{t("map:orbNoteHidden")}</p>
          ) : html === "" ? (
            <p>{t("map:orbPreviewEmpty")}</p>
          ) : (
            <div className="orb-modal__md" dangerouslySetInnerHTML={{ __html: html }} />
          )}
        </div>
      </div>
    </div>
  );
}
