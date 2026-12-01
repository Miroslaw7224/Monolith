"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/src/i18n/useT";
import { search, type SearchHit, type SearchItem } from "./search";

const MAX_RESULTS = 8;
const IDLE_FLY_MS = 300;

/** Czy fokus jest w polu edycji (wtedy `/` jest zwykłym znakiem). */
function isEditable(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    (el as HTMLElement).isContentEditable === true
  );
}

/**
 * Wyszukiwarka (§6.3): `/` ustawia fokus, wyniki na żywo; po 300 ms bez pisania kamera leci do najlepszego trafienia,
 * Enter albo klik wyniku otwiera notatkę, Esc czyści.
 */
export function SearchBox({
  items,
  onHits,
  onFly,
  onPick,
  resetKey = 0,
}: {
  items: SearchItem[];
  onHits: (hits: SearchHit[] | null) => void;
  onFly: (index: number) => void;
  onPick: (index: number) => void;
  /** Zmiana wartości czyści zapytanie (zaznaczenie mózgu, B16). */
  resetKey?: number;
}) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  /** Lista wyników chowa się po wyborze notatki i wraca przy dalszym pisaniu. */
  const [open, setOpen] = useState(true);
  const pick = (i: number) => {
    setOpen(false);
    onPick(i);
  };
  const hits = useMemo(() => search(query, items), [query, items]);

  useEffect(() => {
    setQuery("");
    setOpen(true);
  }, [resetKey]);

  useEffect(() => {
    onHits(query.trim() === "" ? null : hits);
  }, [hits, query, onHits]);

  useEffect(() => {
    if (hits.length === 0) return;
    const id = window.setTimeout(() => onFly(hits[0].i), IDLE_FLY_MS);
    return () => window.clearTimeout(id);
  }, [hits, onFly]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditable(document.activeElement)) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const byIndex = useMemo(() => new Map(items.map((it) => [it.i, it])), [items]);

  return (
    <div className="orb-search">
      <input
        ref={inputRef}
        type="search"
        className="orb-search__input"
        value={query}
        placeholder={t("map:orbSearchPlaceholder", { count: items.length })}
        aria-label={t("map:orbSearchAria")}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setQuery("");
            inputRef.current?.blur();
          } else if (e.key === "Enter" && hits.length > 0) {
            pick(hits[0].i);
          }
        }}
      />
      {open && hits.length > 0 ? (
        <ul className="orb-search__results" aria-label={t("map:orbSearchResultsAria")}>
          {hits.slice(0, MAX_RESULTS).map((h) => (
            <li key={h.i}>
              <button type="button" onClick={() => pick(h.i)}>
                {byIndex.get(h.i)?.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
