"use client";

import React, { useEffect, useState } from "react";
import { useT } from "@/src/i18n/useT";
import type { OrbGraph } from "./model";

export type PanelTarget =
  | { kind: "note"; index: number }
  | { kind: "project"; id: string }
  | { kind: "skillGroup"; id: string }
  | { kind: "projects" }
  | { kind: "skills" }
  | { kind: "brain" };

/** `body`: pełna treść markdown do podglądu w modalu (brak = tylko fragment). */
export type Excerpt = { excerpt: string | null; body?: string | null; hidden?: "work" };

export type NotePanelProps = {
  target: PanelTarget;
  graph: OrbGraph;
  loadExcerpt: (id: string) => Promise<Excerpt>;
  onJump: (index: number) => void;
  onSelectProject: (id: string) => void;
  onSelectSkillGroup: (id: string) => void;
  /** Podgląd pełnej treści notatki albo pliku projektu (`id` z mapy) w modalu. */
  onPreviewNote: (id: string, title: string) => void;
  /** Podgląd treści skilla w modalu. */
  onPreviewSkill: (slug: string, name: string) => void;
  onOpenProject: (id: string) => void;
  /** Podgląd treści mózgu (`GET /api/map/brain`) w modalu. */
  onPreviewBrain: () => void;
  onClose: () => void;
};

/** B18: panel mózgu; sekcje bez wpisów są ukryte. */
function BrainBody({ graph, p }: { graph: OrbGraph; p: NotePanelProps }) {
  const t = useT();
  const links = graph.brain?.links ?? [];
  const projects = links.flatMap((l) =>
    l.kind === "project" ? graph.projects.filter((x) => x.id === l.id).slice(0, 1) : []
  );
  const groupIds = [...new Set(links.flatMap((l) => (l.kind === "skill" ? [l.groupId] : [])))];
  const groups = groupIds.flatMap((id) => graph.skills.filter((g) => g.id === id));
  const notes = links.flatMap((l) => {
    const index = l.kind === "note" ? graph.index.get(l.id) : undefined;
    return index === undefined ? [] : [index];
  });
  const files = links.flatMap((l) => (l.kind === "leaf" ? [l.label] : []));
  const empty = projects.length + groups.length + notes.length + files.length === 0;
  return (
    <>
      <h2 className="orb-panel__title">{t("map:orbBrainTitle")}</h2>
      <p className="orb-panel__meta">NEXUS/CLAUDE.global.md</p>
      {empty ? <p className="orb-panel__excerpt">{t("map:orbBrainEmpty")}</p> : null}
      {projects.length > 0 ? (
        <>
          <h3 className="orb-panel__h">{t("map:orbProjects")}</h3>
          <ul className="orb-panel__list orb-panel__list--hex">
            {projects.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  className="orb-panel__hex"
                  onClick={() => p.onSelectProject(x.id)}
                >
                  {x.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {groups.length > 0 ? (
        <>
          <h3 className="orb-panel__h">{t("map:orbSkills")}</h3>
          <ul className="orb-panel__list">
            {groups.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  className="orb-panel__link"
                  onClick={() => p.onSelectSkillGroup(g.id)}
                >
                  {g.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {notes.length > 0 ? (
        <>
          <h3 className="orb-panel__h">{t("map:orbBrainNotes")}</h3>
          <ul className="orb-panel__list">
            {notes.map((i) => (
              <li key={graph.ids[i]}>
                <button type="button" className="orb-panel__link" onClick={() => p.onJump(i)}>
                  {graph.labels[i]}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {files.length > 0 ? (
        <>
          <h3 className="orb-panel__h">{t("map:orbBrainFiles")}</h3>
          <ul className="orb-panel__list">
            {files.map((f) => (
              <li key={f} className="orb-panel__file">
                {f}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <button type="button" className="orb-panel__primary" onClick={p.onPreviewBrain}>
        {t("map:orbPreview")}
      </button>
    </>
  );
}

type ExcerptState = { status: "loading" } | { status: "ok"; data: Excerpt } | { status: "error" };

function NoteBody({
  index,
  graph,
  loadExcerpt,
  onJump,
  onSelectProject,
  onPreviewNote,
}: { index: number } & Pick<
  NotePanelProps,
  "graph" | "loadExcerpt" | "onJump" | "onSelectProject" | "onPreviewNote"
>) {
  const t = useT();
  const [state, setState] = useState<ExcerptState>({ status: "loading" });
  const id = graph.ids[index];
  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    loadExcerpt(id).then(
      (data) => !cancelled && setState({ status: "ok", data }),
      () => !cancelled && setState({ status: "error" })
    );
    return () => {
      cancelled = true;
    };
  }, [id, loadExcerpt]);
  const cluster = graph.clusters[graph.clusterOf[index]];
  const type = graph.types[index];
  const projectLabel = (pid: string) => graph.projects.find((p) => p.id === pid)?.label ?? pid;
  return (
    <>
      <h2 className="orb-panel__title">{graph.labels[index]}</h2>
      <p className="orb-panel__meta">
        <span className="orb-panel__cat" style={{ "--c": cluster?.color } as React.CSSProperties}>
          {cluster?.label}
        </span>
        {type ? <span>{t("map:orbNoteType", { type })}</span> : null}
      </p>
      <p className="orb-panel__excerpt" aria-live="polite">
        {state.status === "loading"
          ? t("map:orbNoteLoading")
          : state.status === "error"
            ? t("map:orbNoteFailed")
            : state.data.hidden === "work"
              ? t("map:orbNoteHidden")
              : state.data.excerpt}
      </p>
      {state.status === "ok" && state.data.hidden !== "work" ? (
        <button
          type="button"
          className="orb-panel__primary"
          onClick={() => onPreviewNote(id, graph.labels[index])}
        >
          {t("map:orbPreview")}
        </button>
      ) : null}
      {graph.neighbors[index].length > 0 ? (
        <section>
          <h3 className="orb-panel__h">{t("map:orbNoteLinks")}</h3>
          <ul className="orb-panel__list">
            {graph.neighbors[index].map((j) => (
              <li key={j}>
                <button type="button" className="orb-panel__link" onClick={() => onJump(j)}>
                  {graph.labels[j]}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {graph.nodeProjects[index].length > 0 ? (
        <section>
          <h3 className="orb-panel__h">{t("map:orbNoteProjects")}</h3>
          <ul className="orb-panel__list orb-panel__list--hex">
            {graph.nodeProjects[index].map((pid) => (
              <li key={pid}>
                <button
                  type="button"
                  className="orb-panel__hex"
                  onClick={() => onSelectProject(pid)}
                >
                  {projectLabel(pid)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/** Panel boczny: notatka, projekt, kategoria skilli albo lista z zakładek (Projekty, Skille). */
export function NotePanel(p: NotePanelProps) {
  const t = useT();
  const { target, graph } = p;
  let body: React.ReactNode = null;
  if (target.kind === "note") {
    body = <NoteBody index={target.index} {...p} />;
  } else if (target.kind === "project") {
    const project = graph.projects.find((x) => x.id === target.id);
    body = project ? (
      <>
        <h2 className="orb-panel__title">{project.label}</h2>
        {project.owner === "work" ? <p className="orb-panel__badge">{t("map:orbWork")}</p> : null}
        <h3 className="orb-panel__h">{t("map:orbProjectFiles")}</h3>
        <ul className="orb-panel__list">
          {project.files.map((f) => (
            <li key={f.id} className="orb-panel__file">
              {/* Pliki projektów etatowych nie oddają treści, więc nie mają podglądu. */}
              {project.owner === "work" ? (
                f.label
              ) : (
                <button
                  type="button"
                  className="orb-panel__link orb-panel__skill"
                  title={t("map:orbPreview")}
                  onClick={() => p.onPreviewNote(f.id, f.label)}
                >
                  {f.label}
                </button>
              )}
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="orb-panel__primary"
          onClick={() => p.onOpenProject(project.id)}
        >
          {t("map:orbOpenProject")}
        </button>
      </>
    ) : null;
  } else if (target.kind === "skillGroup") {
    const group = graph.skills.find((x) => x.id === target.id);
    const projectLabel = (pid: string) => graph.projects.find((x) => x.id === pid)?.label;
    body = group ? (
      <>
        <h2 className="orb-panel__title">{group.label}</h2>
        <p className="orb-panel__meta">{t("map:orbSkillsCount", { n: group.skills.length })}</p>
        <ul className="orb-panel__list">
          {group.skills.map((s) => (
            <li key={s.slug} className="orb-panel__file">
              <button
                type="button"
                className="orb-panel__link orb-panel__skill"
                title={t("map:orbPreview")}
                onClick={() => p.onPreviewSkill(s.slug, s.name)}
              >
                {s.name}
              </button>
              <p className="orb-panel__excerpt">{s.summary}</p>
              <ul className="orb-panel__list orb-panel__list--hex">
                {s.projects.flatMap((pid) => {
                  const label = projectLabel(pid);
                  return label
                    ? [
                        <li key={pid}>
                          <button
                            type="button"
                            className="orb-panel__hex"
                            onClick={() => p.onSelectProject(pid)}
                          >
                            {label}
                          </button>
                        </li>,
                      ]
                    : [];
                })}
              </ul>
            </li>
          ))}
        </ul>
      </>
    ) : null;
  } else if (target.kind === "brain") {
    body = <BrainBody graph={graph} p={p} />;
  } else if (target.kind === "projects") {
    body = (
      <>
        <h2 className="orb-panel__title">{t("map:orbProjects")}</h2>
        <ul className="orb-panel__list" aria-label={t("map:orbProjectsListAria")}>
          {graph.projects.map((x) => (
            <li key={x.id}>
              <button
                type="button"
                className="orb-panel__link"
                onClick={() => p.onSelectProject(x.id)}
              >
                {x.label}
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  } else {
    body = (
      <>
        <h2 className="orb-panel__title">{t("map:orbSkills")}</h2>
        <ul className="orb-panel__list" aria-label={t("map:orbSkillsListAria")}>
          {graph.skills.map((g) => (
            <li key={g.id}>
              <button
                type="button"
                className="orb-panel__link"
                onClick={() => p.onSelectSkillGroup(g.id)}
              >
                {`${g.label} (${g.skills.length})`}
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <aside className="orb-panel" aria-live="polite">
      <button
        type="button"
        className="orb-panel__close"
        aria-label={t("map:orbClose")}
        onClick={p.onClose}
      >
        ×
      </button>
      {body}
    </aside>
  );
}
