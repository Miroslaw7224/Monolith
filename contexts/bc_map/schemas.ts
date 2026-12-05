import { z } from "zod";
import type { Agent, BrainLink, MapGraph, MapNotePreview, Routines, SkillsUsage } from "./models";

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

/** Cel wskazany przez mózg (globalny `CLAUDE.md`). */
export const BrainLinkDtoSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("project"), id: z.string() }),
  z.object({ kind: z.literal("skill"), slug: z.string(), groupId: z.string() }),
  z.object({ kind: z.literal("note"), id: z.string() }),
  z.object({ kind: z.literal("leaf"), label: z.string() }),
]);

/** `path` to stała etykieta (jak `BRAIN_PATH_LABEL` w models; schemas importuje stamtąd tylko typy), nigdy ścieżka z `$HOME`. */
export const MapBrainDtoSchema = z.object({
  path: z.literal("NEXUS/CLAUDE.global.md"),
  links: z.array(BrainLinkDtoSchema),
});

/** `GET /api/map/brain`: treść pliku mózgu dla panelu. */
export const MapBrainBodyDtoSchema = z.object({ body: z.string() });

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
  /** Opcjonalne: brak pola = graf sprzed mózgu, `null` = plik mózgu niedostępny. */
  brain: MapBrainDtoSchema.nullable().optional(),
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
export type BrainLinkDto = z.infer<typeof BrainLinkDtoSchema>;
export type MapBrainDto = z.infer<typeof MapBrainDtoSchema>;
export type MapBrainBodyDto = z.infer<typeof MapBrainBodyDtoSchema>;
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
    ...(graph.brain !== undefined
      ? {
          brain:
            graph.brain === null
              ? null
              : { path: graph.brain.path, links: graph.brain.links.map(toBrainLinkDto) },
        }
      : {}),
    warnings: [...graph.warnings],
  };
}

/** Jawne kopiowanie pól wg rodzaju: nic spoza schematu nie przejdzie do odpowiedzi. */
function toBrainLinkDto(l: BrainLink): BrainLinkDto {
  switch (l.kind) {
    case "project":
      return { kind: "project", id: l.id };
    case "skill":
      return { kind: "skill", slug: l.slug, groupId: l.groupId };
    case "note":
      return { kind: "note", id: l.id };
    case "leaf":
      return { kind: "leaf", label: l.label };
  }
}

export function toBrainBodyDto(r: { body: string }): MapBrainBodyDto {
  return { body: r.body };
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

/** `GET /api/map/skills-usage?days=7|30&refresh=1`; brak `days` = 30. */
export const MapSkillsUsageQuerySchema = z.object({
  days: z
    .enum(["7", "30"])
    .default("30")
    .transform((v) => (v === "7" ? (7 as const) : (30 as const))),
  refresh: z
    .literal("1")
    .optional()
    .transform((v) => v === "1"),
});

export const SkillUsageDtoSchema = z.object({
  name: z.string(),
  slug: z.string().nullable(),
  uses: count,
  tokens: count,
  tokensPerRun: count,
  tokensPerWeek: count,
});

export const SkillsUsageDtoSchema = z.object({
  days: z.union([z.literal(7), z.literal(30)]),
  totalTokens: count,
  totalUses: count,
  warnings: count,
  items: z.array(SkillUsageDtoSchema),
});

export type SkillUsageDto = z.infer<typeof SkillUsageDtoSchema>;
export type SkillsUsageDto = z.infer<typeof SkillsUsageDtoSchema>;

export function toSkillsUsageDto(u: SkillsUsage): SkillsUsageDto {
  const weeks = u.days / 7;
  const items = u.items.map((i) => ({
    ...i,
    tokensPerRun: i.uses === 0 ? 0 : Math.round(i.tokens / i.uses),
    tokensPerWeek: Math.round(i.tokens / weeks),
  }));
  return {
    days: u.days,
    warnings: u.warnings,
    totalUses: items.reduce((s, i) => s + i.uses, 0),
    totalTokens: items.reduce((s, i) => s + i.tokens, 0),
    items,
  };
}

// ── Rutyny: GET /api/map/routines ─────────────────────────────────────────────

/** `GET /api/map/routines?refresh=1`. */
export const MapRoutinesQuerySchema = z.object({
  refresh: z
    .literal("1")
    .optional()
    .transform((v) => v === "1"),
});

const WeekdaySchema = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);

export const RoutineDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["app", "system", "hook", "skill", "reminder"]),
  source: z.enum(["reminder", "builtin", "registry"]),
  status: z.enum(["active", "on_demand", "paused"]),
  schedule: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("every"),
      n: count,
      unit: z.enum(["d", "w", "m"]),
      next: z.string(),
    }),
    z.object({ type: z.literal("onAppOpen") }),
    z.object({ type: z.literal("text"), text: z.string() }),
  ]),
  days: z.array(WeekdaySchema).nullable(),
  tokens: z.discriminatedUnion("state", [
    z.object({ state: z.literal("count"), perWeek: count }),
    z.object({ state: z.literal("none") }),
    z.object({ state: z.literal("unknown") }),
  ]),
  note: z.string().nullable(),
  skill: z.string().nullable(),
});

export const RoutinesDtoSchema = z.object({
  routines: z.array(RoutineDtoSchema),
  skipped: count,
  registryError: z.boolean(),
  totalTokensPerWeek: count,
});

export type RoutineDto = z.infer<typeof RoutineDtoSchema>;
export type RoutinesDto = z.infer<typeof RoutinesDtoSchema>;

export function toRoutinesDto(r: Routines): RoutinesDto {
  return {
    routines: r.items,
    skipped: r.skipped,
    registryError: r.registryError,
    totalTokensPerWeek: r.totalTokensPerWeek,
  };
}
