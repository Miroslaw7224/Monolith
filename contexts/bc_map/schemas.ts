import { z } from "zod";
import type { Agent, MapGraph, MapNotePreview } from "./models";

const count = z.number().int().nonnegative();

export const MapClusterDtoSchema = z.object({
  id: z.string(),
  label: z.string(),
  group: z.enum(["projects", "knowledge", "ai2030", "skills"]),
  size: count,
  projectId: z.string().optional(),
  owner: z.enum(["personal", "work"]).optional(),
  soon: z.boolean().optional(),
});

export const MapNodeDtoSchema = z.object({
  id: z.string(),
  label: z.string(),
  cluster: z.string(),
  links: count,
  categories: z.array(z.string()),
  type: z.string().optional(),
  words: count,
});

export const MapToolDtoSchema = z.object({
  id: z.string(),
  label: z.string(),
  url: z.string(),
});

export const MapSkillDtoSchema = z.object({
  slug: z.string(),
  name: z.string(),
  summary: z.string(),
  projects: z.array(z.string()),
});

/** Heks pierścienia Skille (kategoria). Bez treści, szablonów i `description` skilli (S10). */
export const MapSkillGroupDtoSchema = z.object({
  id: z.string(),
  label: z.string(),
  skills: z.array(MapSkillDtoSchema),
  projects: z.array(z.object({ id: z.string(), weight: z.number().int().positive() })),
});

export const MapEdgeDtoSchema = z.object({
  from: z.string(),
  to: z.string(),
  weight: z.number().int().positive(),
  type: z.enum(["link", "project"]),
});

export const MapClusterEdgeDtoSchema = z.object({
  from: z.string(),
  to: z.string(),
  weight: z.number().int().positive(),
});

export const MapGraphDtoSchema = z.object({
  clusters: z.array(MapClusterDtoSchema),
  nodes: z.array(MapNodeDtoSchema),
  edges: z.array(MapEdgeDtoSchema),
  clusterEdges: z.array(MapClusterEdgeDtoSchema),
  tiles: z.object({
    neurons: z.object({ total: count, knowledge: count, ai2030: count, projects: count }),
    dependencies: count,
    /** D12: brak danych o blokerach. */
    blockers: z.null(),
  }),
  tools: z.array(MapToolDtoSchema),
  /** Opcjonalne: starsze fixtury i mock nowej mapy mogą go nie mieć. */
  skills: z.array(MapSkillGroupDtoSchema).optional(),
  warnings: z.array(z.string()),
});

/** `GET /api/map/note?id=`: id notatki mapy (ścieżka względem Vault bez `.md`). */
export const MapNoteQuerySchema = z.object({ id: z.string().trim().min(1).max(300) });

export const MapNoteDtoSchema = z.object({
  id: z.string(),
  excerpt: z.string().nullable(),
  body: z.string().nullable(),
  hidden: z.literal("work").optional(),
});

export const AgentDtoSchema = z.object({
  address: z.string(),
  label: z.string(),
  state: z.string(),
  status: z.string().optional(),
  projectId: z.string().optional(),
  where: z.string().optional(),
});

export const MapAgentsDtoSchema = z.object({
  agents: z.array(AgentDtoSchema),
  available: z.boolean(),
});

export type MapClusterDto = z.infer<typeof MapClusterDtoSchema>;
export type MapNodeDto = z.infer<typeof MapNodeDtoSchema>;
export type MapEdgeDto = z.infer<typeof MapEdgeDtoSchema>;
export type MapClusterEdgeDto = z.infer<typeof MapClusterEdgeDtoSchema>;
export type MapGraphDto = z.infer<typeof MapGraphDtoSchema>;
export type MapToolDto = z.infer<typeof MapToolDtoSchema>;
export type MapSkillGroupDto = z.infer<typeof MapSkillGroupDtoSchema>;
export type MapNoteDto = z.infer<typeof MapNoteDtoSchema>;
export type AgentDto = z.infer<typeof AgentDtoSchema>;
export type MapAgentsDto = z.infer<typeof MapAgentsDtoSchema>;

export function toGraphDto(graph: MapGraph): MapGraphDto {
  return {
    clusters: graph.clusters.map((c) => ({
      id: c.id,
      label: c.label,
      group: c.group,
      size: c.size,
      ...(c.projectId !== undefined ? { projectId: c.projectId } : {}),
      ...(c.owner !== undefined ? { owner: c.owner } : {}),
      ...(c.soon ? { soon: true } : {}),
    })),
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      label: n.label,
      cluster: n.cluster,
      links: n.links,
      categories: [...n.categories],
      ...(n.type !== undefined ? { type: n.type } : {}),
      words: n.words,
    })),
    edges: graph.edges.map((e) => ({ from: e.from, to: e.to, weight: e.weight, type: e.type })),
    clusterEdges: graph.clusterEdges.map((e) => ({ from: e.from, to: e.to, weight: e.weight })),
    tiles: {
      neurons: { ...graph.tiles.neurons },
      dependencies: graph.tiles.dependencies,
      blockers: null,
    },
    tools: graph.tools.map((t) => ({ id: t.id, label: t.label, url: t.url })),
    skills: graph.skills.map((g) => ({
      id: g.id,
      label: g.label,
      skills: g.skills.map((s) => ({
        slug: s.slug,
        name: s.name,
        summary: s.summary,
        projects: [...s.projects],
      })),
      projects: g.projects.map((p) => ({ id: p.id, weight: p.weight })),
    })),
    warnings: [...graph.warnings],
  };
}

export function toNoteDto(p: MapNotePreview): MapNoteDto {
  return {
    id: p.id,
    excerpt: p.excerpt,
    body: p.body,
    ...(p.hidden !== undefined ? { hidden: p.hidden } : {}),
  };
}

/** Jawne kopiowanie pól: żadne dodatkowe pole (np. `cwd`) nie przejdzie do odpowiedzi. */
export function toAgentDto(a: Agent): AgentDto {
  return {
    address: a.address,
    label: a.label,
    state: a.state,
    ...(a.status !== undefined ? { status: a.status } : {}),
    ...(a.projectId !== undefined ? { projectId: a.projectId } : {}),
    ...(a.where !== undefined ? { where: a.where } : {}),
  };
}

export function toAgentsDto(result: { available: boolean; agents: Agent[] }): MapAgentsDto {
  return { available: result.available, agents: result.agents.map(toAgentDto) };
}
