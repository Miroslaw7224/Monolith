"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/src/i18n/useT";
import type { BoardDocDto, BoardDto as Board, BoardSummaryDto } from "@/contexts/bc_board/schemas";
import { updateTileText } from "@/src/features/board/boardActions";
import { BoardCanvas, type BoardCanvasLabels } from "@/src/features/board/BoardCanvas";
import { BoardList } from "@/src/features/board/BoardList";
import { BoardSwitcher } from "@/src/features/board/BoardSwitcher";
import { ConfirmDeleteDialog } from "@/src/features/board/ConfirmDeleteDialog";
import { FrameNameDialog } from "@/src/features/board/FrameNameDialog";
import { readActiveBoardId, storeActiveBoardId } from "@/src/features/board/boardActive";
import { boardToHtml, downloadBoardHtml, exportFileName } from "@/src/features/board/boardExport";
import { currentLang } from "@/src/i18n";
import { TileDialog } from "@/src/features/board/TileDialog";
import "./board.css";

export interface BoardTabLabels {
  canvas: string;
  list: string;
  saveFailed: string;
  loadFailed: string;
  retry: string;
  outside: string;
  tileTitle: string;
  tileNote: string;
  close: string;
}

const JSON_HEADERS = { "content-type": "application/json" };

function sortSummaries(boards: BoardSummaryDto[]): BoardSummaryDto[] {
  return [...boards].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function summaryOf(doc: BoardDocDto): BoardSummaryDto {
  return { id: doc.id, title: doc.title, updatedAt: doc.updatedAt };
}

export function BoardTab({
  apiFetch,
  labels,
  canvasLabels,
}: {
  apiFetch: (url: string, options?: RequestInit) => Promise<Response>;
  labels: BoardTabLabels;
  canvasLabels: BoardCanvasLabels;
}) {
  const t = useT();
  const [boards, setBoards] = useState<BoardSummaryDto[] | null>(null);
  const [board, setBoard] = useState<BoardDocDto | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [view, setView] = useState<"canvas" | "list">("canvas");
  const [openTileId, setOpenTileId] = useState<string | null>(null);
  const [canvasDialog, setCanvasDialog] = useState(false);
  const [naming, setNaming] = useState<"create" | "rename" | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  /** Tablica na ekranie; odpowiedzi dla innej tablicy (spóźnione po przełączeniu) nie trafiają do stanu. */
  const activeIdRef = useRef<string | null>(null);
  /** Numer ostatniego zapisu; odpowiedź starszego PUT nie cofa nowszej edycji na ekranie. */
  const saveSeqRef = useRef(0);

  const upsertSummary = useCallback((doc: BoardDocDto) => {
    setBoards((prev) =>
      sortSummaries([summaryOf(doc), ...(prev ?? []).filter((b) => b.id !== doc.id)])
    );
  }, []);

  const show = useCallback((doc: BoardDocDto | null) => {
    activeIdRef.current = doc?.id ?? null;
    if (doc) storeActiveBoardId(doc.id);
    setBoard(doc);
    setOpenTileId(null);
    setCanvasDialog(false);
    setSaveError(false);
  }, []);

  const open = useCallback(
    async (id: string) => {
      activeIdRef.current = id;
      setLoadError(false);
      const response = await apiFetch(`/api/boards/${encodeURIComponent(id)}`);
      if (activeIdRef.current !== id) return;
      if (!response.ok) {
        setLoadError(true);
        return;
      }
      const doc = (await response.json()) as BoardDocDto;
      if (activeIdRef.current !== id) return;
      show(doc);
    },
    [apiFetch, show]
  );

  const load = useCallback(async () => {
    setLoadError(false);
    const response = await apiFetch("/api/boards");
    if (!response.ok) {
      setLoadError(true);
      return;
    }
    const list = (await response.json()) as BoardSummaryDto[];
    setBoards(list);
    const remembered = readActiveBoardId();
    const target = list.find((b) => b.id === remembered) ?? list[0];
    if (target) await open(target.id);
    else show(null);
  }, [apiFetch, open, show]);

  useEffect(() => {
    void load();
  }, [load]);

  async function persist(next: Board) {
    if (!board) return;
    const id = board.id;
    const seq = ++saveSeqRef.current;
    setBoard({ ...board, ...next });
    const response = await apiFetch(`/api/boards/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ tiles: next.tiles, frames: next.frames, edges: next.edges }),
    });
    if (activeIdRef.current !== id) return;
    if (!response.ok) {
      setSaveError(true);
      return;
    }
    const saved = (await response.json()) as BoardDocDto;
    upsertSummary(saved);
    if (activeIdRef.current !== id || seq !== saveSeqRef.current) return;
    // tytuł bierzemy z ekranu: zmiana nazwy (PATCH) mogła skończyć się w trakcie tego PUT
    setBoard((prev) => (prev ? { ...saved, title: prev.title } : prev));
    setSaveError(false);
  }

  async function submitName(title: string) {
    const mode = naming;
    setNaming(null);
    const renaming = mode === "rename" && board;
    const startedOn = activeIdRef.current;
    const response = await apiFetch(
      renaming ? `/api/boards/${encodeURIComponent(board.id)}` : "/api/boards",
      {
        method: renaming ? "PATCH" : "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ title }),
      }
    );
    if (!response.ok) {
      if (activeIdRef.current === startedOn) setSaveError(true);
      return;
    }
    const doc = (await response.json()) as BoardDocDto;
    upsertSummary(doc);
    if (renaming) {
      if (activeIdRef.current === doc.id)
        setBoard((prev) => (prev ? { ...prev, title: doc.title } : prev));
    } else {
      show(doc);
    }
  }

  async function removeBoard() {
    setConfirmingDelete(false);
    if (!board) return;
    const id = board.id;
    const response = await apiFetch(`/api/boards/${encodeURIComponent(id)}`, { method: "DELETE" });
    const stillActive = activeIdRef.current === id;
    if (!response.ok) {
      if (stillActive) setSaveError(true);
      return;
    }
    const rest = (boards ?? []).filter((b) => b.id !== id);
    setBoards((prev) => (prev ?? []).filter((b) => b.id !== id));
    // użytkownik przełączył się w trakcie usuwania: zostaje na wybranej tablicy
    if (!stillActive) return;
    if (rest[0]) await open(rest[0].id);
    else show(null);
  }

  const openTile = board?.tiles.find((tile) => tile.id === openTileId) ?? null;

  function downloadHtml() {
    if (!board) return;
    const now = new Date();
    const html = boardToHtml(
      board,
      {
        lang: currentLang(),
        title: board.title,
        exportedAt: t("planning:boardExportedAt"),
        next: t("planning:boardExportNext"),
        outside: labels.outside,
      },
      now
    );
    downloadBoardHtml(html, exportFileName(board.title, now, t("planning:boardExportFilePrefix")));
  }

  const nameDialog = naming ? (
    <FrameNameDialog
      title={t(
        naming === "create" ? "planning:boardNameNewTitle" : "planning:boardNameRenameTitle"
      )}
      initialTitle={naming === "rename" ? (board?.title ?? "") : ""}
      chip={t("planning:boardDialogChipBoard")}
      submitLabel={t(naming === "create" ? "planning:boardCreate" : "planning:boardSave")}
      cancelLabel={t("planning:boardCancel")}
      onSubmit={(title) => void submitName(title)}
      onCancel={() => setNaming(null)}
    />
  ) : null;

  if (loadError || boards === null || (boards.length > 0 && board === null)) {
    return (
      <div className="plo" data-card="plotno">
        <div className="plo-state-wrap">
          {loadError ? (
            <>
              <p className="plo-state plo-state--error">{labels.loadFailed}</p>
              <button type="button" className="btn plo-btn" onClick={() => void load()}>
                {labels.retry}
              </button>
            </>
          ) : (
            <p className="plo-state">{t("planning:boardLoading")}</p>
          )}
        </div>
      </div>
    );
  }

  if (board === null) {
    return (
      <div className="plo" data-card="plotno">
        <div className="plo-state-wrap">
          <p className="plo-state">{t("planning:boardEmpty")}</p>
          <button
            type="button"
            className="btn btn--primary plo-btn plo-btn--primary"
            onClick={() => setNaming("create")}
          >
            {t("planning:boardCreateFirst")}
          </button>
        </div>
        {nameDialog}
      </div>
    );
  }

  const tilesNoun = t("planning:boardCountTile", { count: board.tiles.length });
  const framesNoun = t("planning:boardCountFrame", { count: board.frames.length });
  const edgesNoun = t("planning:boardCountEdge", { count: board.edges.length });
  const subText = t("planning:boardStatsFormat", {
    tiles: board.tiles.length,
    tilesNoun,
    frames: board.frames.length,
    framesNoun,
    edges: board.edges.length,
    edgesNoun,
  });

  return (
    <div className="plo" data-card="plotno">
      <header className="view-head plo-head">
        <div>
          <p className="view-head__eyebrow plo-eyebrow">{t("planning:boardEyebrow")}</p>
          <h1 className="view-head__title plo-title">
            <BoardSwitcher
              boards={boards}
              activeId={board.id}
              onSelect={(id) => {
                if (id !== board.id) void open(id);
              }}
              onCreate={() => setNaming("create")}
              onRename={() => setNaming("rename")}
              onDelete={() => setConfirmingDelete(true)}
            />
          </h1>
          <p className="view-head__sub plo-sub">{subText}</p>
        </div>
        <div className="view-head__actions plo-head__actions">
          <button
            type="button"
            className="btn plo-btn"
            disabled={board.tiles.length === 0 && board.frames.length === 0}
            onClick={downloadHtml}
          >
            {t("planning:boardExportButton")}
          </button>
          <div className="tabs plo-tabs">
            <button
              type="button"
              className={`tabs__btn plo-tab-btn ${view === "canvas" ? "plo-tab-btn--active" : ""}`}
              aria-pressed={view === "canvas"}
              onClick={() => setView("canvas")}
            >
              {labels.canvas}
            </button>
            <button
              type="button"
              className={`tabs__btn plo-tab-btn ${view === "list" ? "plo-tab-btn--active" : ""}`}
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              {labels.list}
            </button>
          </div>
        </div>
      </header>

      {saveError ? (
        <div className="plo-alert" role="alert">
          {labels.saveFailed}
        </div>
      ) : null}

      <div className="plo-main">
        {view === "canvas" ? (
          <BoardCanvas
            key={board.id}
            boardId={board.id}
            board={board}
            labels={canvasLabels}
            dialogOpen={Boolean(openTile) || canvasDialog || naming !== null || confirmingDelete}
            onChange={(next) => void persist(next)}
            onDialogOpenChange={setCanvasDialog}
            onTileAdded={setOpenTileId}
            onOpenTile={setOpenTileId}
          />
        ) : (
          <BoardList board={board} outsideLabel={labels.outside} onOpen={setOpenTileId} />
        )}
      </div>

      {openTile ? (
        <TileDialog
          tile={openTile}
          titleLabel={labels.tileTitle}
          noteLabel={labels.tileNote}
          closeLabel={labels.close}
          onSave={(patch) => {
            const next = updateTileText(board, openTile.id, patch.title, patch.note, patch.label);
            setOpenTileId(null);
            if (next) void persist(next);
          }}
        />
      ) : null}

      {nameDialog}

      {confirmingDelete ? (
        <ConfirmDeleteDialog
          title={t("planning:boardDeleteBoardTitle")}
          lines={[
            t("planning:boardDeleteBoardLine", { title: board.title, count: board.tiles.length }),
          ]}
          confirmLabel={t("planning:boardDelete")}
          cancelLabel={t("planning:boardCancel")}
          onConfirm={() => void removeBoard()}
          onCancel={() => setConfirmingDelete(false)}
        />
      ) : null}
    </div>
  );
}
