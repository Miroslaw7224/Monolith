"use client";

import React from "react";
import type { MapGraphDto } from "@/contexts/bc_map/schemas";
import { useT } from "@/src/i18n/useT";
import "./orb.css";

type ApiFetch = (url: string, options?: RequestInit) => Promise<Response>;

export type KnowledgeMapProps = {
  graph: MapGraphDto;
  apiFetch: ApiFetch;
  onOpenProject: (id: string) => void;
  onDisable: () => void;
};

/** Nowa mapa (spec 2026-11-30-mapa-orb): na razie pusta powłoka. */
export function KnowledgeMap({ graph }: KnowledgeMapProps) {
  const t = useT();
  return (
    <div className="orb" data-state="loading">
      {t("map:orbSceneAria", { notes: graph.nodes.length, clusters: graph.clusters.length })}
    </div>
  );
}
