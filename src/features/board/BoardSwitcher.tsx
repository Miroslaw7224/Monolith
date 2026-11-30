"use client";

import React, { useEffect, useRef, useState } from "react";
import { useT } from "@/src/i18n/useT";
import type { BoardSummaryDto } from "@/contexts/bc_board/schemas";

export function BoardSwitcher({
  boards,
  activeId,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: {
  boards: BoardSummaryDto[];
  activeId: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const active = boards.find((board) => board.id === activeId);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [open]);

  function run(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <div
      ref={rootRef}
      className="plo-switcher"
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        className="plo-switcher__toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${active?.title ?? ""} · ${t("planning:boardSwitcherAria")}`}
        onClick={() => setOpen((value) => !value)}
      >
        {active?.title ?? ""} <span aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div role="menu" className="panel plo-switcher__menu">
          {boards.map((board) => (
            <button
              key={board.id}
              type="button"
              role="menuitemradio"
              aria-checked={board.id === activeId}
              className={`plo-switcher__item ${board.id === activeId ? "plo-switcher__item--active" : ""}`}
              onClick={() => run(() => onSelect(board.id))}
            >
              {board.title}
            </button>
          ))}
          <hr className="plo-switcher__sep" />
          <button
            type="button"
            role="menuitem"
            className="plo-switcher__item"
            onClick={() => run(onCreate)}
          >
            {t("planning:boardNewBoard")}
          </button>
          <button
            type="button"
            role="menuitem"
            className="plo-switcher__item"
            onClick={() => run(onRename)}
          >
            {t("planning:boardRenameBoard")}
          </button>
          <button
            type="button"
            role="menuitem"
            className="plo-switcher__item plo-switcher__item--danger"
            onClick={() => run(onDelete)}
          >
            {t("planning:boardDeleteBoard")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
