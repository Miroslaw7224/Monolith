import type {
  MapBrainDto,
  MapGraphDto,
  MapSkillGroupDto,
  MapToolDto,
} from "@/contexts/bc_map/schemas";
import { colorOf, rgb01 } from "./palette";

/** Płat na kuli: kategoria Wiedzy albo AI-2030. */
export type OrbCluster = {
  id: string;
  label: string;
  color: string;
  count: number;
};

/** Projekt jako heks na pierścieniu (O4); jego pliki nie są punktami na kuli. */
export type OrbProject = {
  id: string;
  label: string;
  owner: "personal" | "work";
  files: { id: string; label: string }[];
};

/**
 * Graf nowej mapy w tablicach: indeks węzła = pozycja w `ids` (posortowane po id).
 * Na kuli są tylko Wiedza i AI-2030; pliki projektów są w `projects[].files`.
 */
export type OrbGraph = {
  ids: string[];
  labels: string[];
  index: Map<string, number>;
  clusters: OrbCluster[];
  /** Indeks płatu w `clusters` dla każdego węzła. */
  clusterOf: Uint16Array;
  /** rgb 0..1, po 3 na węzeł. */
  colors: Float32Array;
  size: Float32Array;
  /** Etykieta kategorii (płatu) węzła, do panelu. */
  categoryOf: string[];
  types: (string | undefined)[];
  /** Cechy do podobieństwa w płacie (O5): `c:` kategorie poboczne, `p:` projekty, `n:` sąsiedzi z linków. */
  features: string[][];
  neighbors: number[][];
  nodeProjects: string[][];
  projects: OrbProject[];
  tools: MapToolDto[];
  /** Heksy pierścienia Skille: kategorie z wagami projektów. */
  skills: MapSkillGroupDto[];
  /** Mózg (globalny `CLAUDE.md`) w środku mapy 2D; `null` = brak węzła mózgu. */
  brain: MapBrainDto | null;
};

/** O10: rozmiar punktu z liczby linków i długości notatki, w `[1, 4]`. */
export function pointSize(links: number, words: number): number {
  const s = 1 + 0.6 * Math.log2(1 + links) + 0.3 * Math.log2(1 + words / 200);
  return Math.min(4, Math.max(1, s));
}

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function toOrbGraph(dto: MapGraphDto): OrbGraph {
  const clusters: OrbCluster[] = [];
  const clusterIndex = new Map<string, number>();
  const projects: OrbProject[] = [];
  const projectById = new Map<string, OrbProject>();

  for (const c of dto.clusters) {
    if (c.group === "knowledge" || c.group === "ai2030") {
      clusterIndex.set(c.id, clusters.length);
      const key = c.group === "ai2030" ? "ai-2030" : c.label;
      clusters.push({ id: c.id, label: c.label, color: colorOf(key), count: 0 });
    } else if (c.group === "projects") {
      const p: OrbProject = {
        id: c.projectId ?? c.id,
        label: c.label,
        owner: c.owner ?? "personal",
        files: [],
      };
      projects.push(p);
      projectById.set(c.id, p);
    }
  }
  projects.sort((a, b) => cmp(a.id, b.id));

  const onSphere = dto.nodes
    .filter((n) => clusterIndex.has(n.cluster))
    .sort((a, b) => cmp(a.id, b.id));
  for (const n of dto.nodes) {
    const p = projectById.get(n.cluster);
    if (p) p.files.push({ id: n.id, label: n.label });
  }
  for (const p of projects) p.files.sort((a, b) => cmp(a.id, b.id));

  const n = onSphere.length;
  const index = new Map(onSphere.map((node, i) => [node.id, i]));
  const clusterOf = new Uint16Array(n);
  const colors = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const neighbors: number[][] = Array.from({ length: n }, () => []);
  const nodeProjects: string[][] = Array.from({ length: n }, () => []);
  const projectIds = new Set(projects.map((p) => p.id));

  for (const e of dto.edges) {
    const a = index.get(e.from);
    if (a === undefined) continue;
    if (e.type === "project") {
      if (projectIds.has(e.to) && !nodeProjects[a].includes(e.to)) nodeProjects[a].push(e.to);
      continue;
    }
    const b = index.get(e.to);
    if (b === undefined || a === b) continue;
    if (!neighbors[a].includes(b)) neighbors[a].push(b);
    if (!neighbors[b].includes(a)) neighbors[b].push(a);
  }
  for (const list of neighbors) list.sort((x, y) => x - y);

  onSphere.forEach((node, i) => {
    const ci = clusterIndex.get(node.cluster) as number;
    clusterOf[i] = ci;
    clusters[ci].count += 1;
    const [r, g, b] = rgb01(clusters[ci].color);
    colors.set([r, g, b], i * 3);
    size[i] = pointSize(node.links, node.words);
  });

  return {
    ids: onSphere.map((x) => x.id),
    labels: onSphere.map((x) => x.label),
    index,
    clusters,
    clusterOf,
    colors,
    size,
    categoryOf: onSphere.map((x) => clusters[clusterIndex.get(x.cluster) as number].label),
    types: onSphere.map((x) => x.type),
    features: onSphere.map((x, i) => [
      ...x.categories.slice(1).map((c) => `c:${c}`),
      ...nodeProjects[i].map((p) => `p:${p}`),
      ...neighbors[i].map((j) => `n:${onSphere[j].id}`),
    ]),
    neighbors,
    nodeProjects,
    projects,
    tools: dto.tools,
    skills: dto.skills ?? [],
    brain: dto.brain ?? null,
  };
}
