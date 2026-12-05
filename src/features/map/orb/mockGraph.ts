import type {
  MapClusterDto,
  MapEdgeDto,
  MapGraphDto,
  MapNodeDto,
  MapSkillGroupDto,
  RoutinesDto,
  SkillsUsageDto,
} from "@/contexts/bc_map/schemas";
import { hashString } from "./palette";
import { rng } from "./random";

/**
 * Mock grafu do strojenia wyglądu i pomiaru wydajności (`?mapMock=N`). Tylko UI i testy.
 * Rozkład kategorii jak w vaulcie z 2026-11-30.
 */
const CATEGORIES: [string, number][] = [
  ["ai-tools", 54],
  ["dev-tools", 37],
  ["testing", 34],
  ["concepts", 21],
  ["ai-security", 20],
  ["databases", 15],
  ["deployment", 8],
  ["llm-api", 7],
  ["methodology", 7],
  ["architecture", 5],
  ["monitoring", 5],
  ["chain", 4],
  ["template", 4],
  ["inne", 2],
];
const AI2030_WEIGHT = 3;

const PROJECTS: { id: string; label: string; owner: "personal" | "work" }[] = [
  { id: "cg", label: "Career Guide (QA)", owner: "work" },
  { id: "code-sensei", label: "Code Sensei", owner: "personal" },
  { id: "english-agent", label: "English Agent", owner: "personal" },
  { id: "gen-podsum-ai", label: "Gen Podsum AI", owner: "personal" },
  { id: "monolith", label: "Monolith", owner: "personal" },
  { id: "nexus", label: "NEXUS", owner: "personal" },
  { id: "portfolio", label: "Portfolio", owner: "personal" },
  { id: "tester-ai", label: "Tester AI", owner: "personal" },
];
const FILES_PER_PROJECT = 4;

const TOOLS = ["Supabase", "Vercel", "Firebase", "GitHub", "n8n", "Cursor"];
const TYPES = ["tool", "library", "api", "note", "concept", "pattern"];
const WORDS_A = [
  "agent",
  "vector",
  "prompt",
  "graph",
  "cache",
  "deploy",
  "trace",
  "schema",
  "eval",
  "token",
];
const WORDS_B = [
  "router",
  "store",
  "guard",
  "flow",
  "index",
  "runner",
  "bridge",
  "kit",
  "lab",
  "hub",
];

/** Podział `total` proporcjonalnie do wag, metodą największych reszt. */
function apportion(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (w / sum) * total);
  const out = raw.map(Math.floor);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  const missing = total - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < missing; k += 1) out[order[k][1]] += 1;
  return out;
}

const SKILL_CATEGORIES = [
  "planowanie",
  "review",
  "testy",
  "wykonanie",
  "wiedza",
  "meta",
  "git",
  "dokumenty",
  "architektura",
];

/** Kategorie skilli mocka: stałe, kategoria `k` ma `k % 4 + 2` skilli, wagi jak w `buildSkillGroups`. */
function mockSkills(): MapSkillGroupDto[] {
  return SKILL_CATEGORIES.map((cat, k) => {
    const skills = Array.from({ length: (k % 4) + 2 }, (_, j) => ({
      slug: `mock-${cat}-${j}`,
      name: `${cat[0].toUpperCase()}${cat.slice(1)} ${j}`,
      summary: "Skill przykładowy",
      projects: [PROJECTS[(k + j) % PROJECTS.length].id],
    }));
    const weights = new Map<string, number>();
    for (const sk of skills)
      for (const id of sk.projects) weights.set(id, (weights.get(id) ?? 0) + 1);
    const projects = [...weights]
      .map(([id, weight]) => ({ id, weight }))
      .sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1));
    return { id: `skill:${cat}`, label: cat, skills, projects };
  });
}

/** Liście mózgu w mocku: pliki spoza mapy. */
const BRAIN_LEAVES = ["AGENTS.md", "hc-gotowe.mdc", "ask-helper.sh", "settings.json", "kodeks.md"];

/** `brain`: mózg z linkami do 2 projektów, 1 kategorii skilli, 3 notatek i 5 liści (`?mapBrain=1`). */
export function makeMockGraph(
  n: number,
  seed: number,
  opts: { brain?: boolean } = {}
): MapGraphDto {
  const rand = rng(seed);
  const pick = <T>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];
  const projectFiles = PROJECTS.length * FILES_PER_PROJECT;
  const skills = mockSkills();
  const sphereCount = Math.max(CATEGORIES.length + 1, n - projectFiles);
  const counts = apportion(sphereCount, [...CATEGORIES.map(([, w]) => w), AI2030_WEIGHT]);

  type Draft = MapNodeDto & { cat: string };
  const drafts: Draft[] = [];
  CATEGORIES.forEach(([cat], ci) => {
    for (let k = 0; k < counts[ci]; k += 1) {
      const second = rand() < 0.5 ? pick(CATEGORIES)[0] : null;
      drafts.push({
        id: `Knowledge/${cat}-${k}`,
        label: `${pick(WORDS_A)} ${pick(WORDS_B)} ${k}`,
        cluster: `knowledge:${cat}`,
        links: 0,
        categories: second && second !== cat ? [cat, second] : [cat],
        type: pick(TYPES),
        words: 50 + Math.floor(rand() * 1950),
        cat,
      });
    }
  });
  for (let k = 0; k < counts[CATEGORIES.length]; k += 1) {
    drafts.push({
      id: `AI-2030/wizja-${k}`,
      label: `AI-2030 wizja ${k}`,
      cluster: "ai-2030",
      links: 0,
      categories: [],
      words: 300 + Math.floor(rand() * 1000),
      cat: "ai-2030",
    });
  }

  const byCat = new Map<string, Draft[]>();
  for (const d of drafts) byCat.set(d.cat, [...(byCat.get(d.cat) ?? []), d]);
  const pairs = new Set<string>();
  const edges: MapEdgeDto[] = [];
  for (const d of drafts) {
    const k = 1 + Math.floor(rand() * 4);
    for (let j = 0; j < k; j += 1) {
      const pool = rand() < 0.7 ? (byCat.get(d.cat) ?? drafts) : drafts;
      const other = pick(pool);
      if (other.id === d.id) continue;
      const [from, to] = d.id < other.id ? [d.id, other.id] : [other.id, d.id];
      const key = `${from}|${to}`;
      if (pairs.has(key)) continue;
      pairs.add(key);
      edges.push({ from, to, weight: 1, type: "link" });
    }
    if (d.cat !== "ai-2030" && rand() < 0.2) {
      edges.push({ from: d.id, to: pick(PROJECTS).id, weight: 1, type: "project" });
    }
  }
  const degree = new Map<string, number>();
  for (const e of edges) {
    if (e.type !== "link") continue;
    degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
    degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
  }

  const nodes: MapNodeDto[] = drafts.map(({ cat: _cat, ...node }) => ({
    ...node,
    links: degree.get(node.id) ?? 0,
  }));
  for (const p of PROJECTS) {
    for (let k = 0; k < FILES_PER_PROJECT; k += 1) {
      nodes.push({
        id: `Projects/${p.id}/plik-${k}`,
        label: ["index", "bugs", "decyzje", "architektura"][k],
        cluster: p.id,
        links: 0,
        categories: [],
        words: 200,
      });
    }
  }
  nodes.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const sizeOf = (id: string) => nodes.filter((x) => x.cluster === id).length;
  const clusters: MapClusterDto[] = [
    ...PROJECTS.map(
      (p): MapClusterDto => ({
        id: p.id,
        label: p.label,
        group: "projects",
        size: sizeOf(p.id),
        projectId: p.id,
        owner: p.owner,
      })
    ),
    ...CATEGORIES.map(
      ([cat]): MapClusterDto => ({
        id: `knowledge:${cat}`,
        label: cat,
        group: "knowledge",
        size: sizeOf(`knowledge:${cat}`),
      })
    ),
    { id: "ai-2030", label: "AI-2030", group: "ai2030", size: sizeOf("ai-2030") },
    // Mock pilnuje „size = liczba węzłów skupiska”; Skille nie mają węzłów, pierścień czyta `skills`.
    { id: "skille", label: "Skille", group: "skills", size: 0 },
  ];

  const inGroup = (g: string) =>
    nodes.filter((x) => clusters.find((c) => c.id === x.cluster)?.group === g).length;
  return {
    clusters,
    nodes,
    edges,
    clusterEdges: [],
    tiles: {
      neurons: {
        total: nodes.length,
        knowledge: inGroup("knowledge"),
        ai2030: inGroup("ai2030"),
        projects: inGroup("projects"),
      },
      dependencies: 0,
      blockers: null,
    },
    tools: TOOLS.map((label) => ({
      id: `mock-${label.toLowerCase()}`,
      label,
      url: `https://${label.toLowerCase()}.example.com/`,
    })),
    skills,
    ...(opts.brain === true
      ? {
          brain: {
            path: "NEXUS/CLAUDE.global.md" as const,
            links: [
              ...PROJECTS.slice(0, 2).map((p) => ({ kind: "project" as const, id: p.id })),
              {
                kind: "skill" as const,
                slug: skills[0].skills[0].slug,
                groupId: skills[0].id,
              },
              ...nodes
                .filter((x) => x.id.startsWith("Knowledge/"))
                .slice(0, 3)
                .map((x) => ({ kind: "note" as const, id: x.id })),
              ...BRAIN_LEAVES.map((label) => ({ kind: "leaf" as const, label })),
            ],
          },
        }
      : {}),
    warnings: [],
  };
}

const LOREM =
  "Notatka testowa mapy wiedzy. Opisuje narzędzie, wzorzec albo pojęcie i łączy się z innymi notatkami tej samej kategorii oraz z projektami, które z niego korzystają.";

/** Fragment notatki z mocka: stały dla `id`, bez zapytań do API. */
export function mockExcerpt(id: string): string {
  const words = LOREM.split(" ");
  const shift = hashString(id) % words.length;
  return [...words.slice(shift), ...words.slice(0, shift)].join(" ");
}

/** Dane zastępcze widoku „Skille” w trybie `?mapMock` (bez czytania prawdziwych logów). */
export function mockSkillsUsage(days: 7 | 30): SkillsUsageDto {
  const names = [
    "writing-plans",
    "brainstorming",
    "executing-plans",
    "pomocnicy-hc",
    "handoff",
    "team-pr-review",
    "bug-projektu",
    "segreguj-inbox",
    "nieużywany",
  ];
  const items = names.map((name, i) => {
    const uses = i === names.length - 1 ? 0 : Math.round(((names.length - i) * days) / 3);
    const tokens = uses * (20_000 + i * 15_000);
    return {
      name,
      slug: name,
      uses,
      tokens,
      tokensPerRun: uses === 0 ? 0 : Math.round(tokens / uses),
      tokensPerWeek: Math.round(tokens / (days / 7)),
    };
  });
  return {
    days,
    warnings: 0,
    items,
    totalUses: items.reduce((s, x) => s + x.uses, 0),
    totalTokens: items.reduce((s, x) => s + x.tokens, 0),
  };
}

/** Dane zastępcze widoku „Rutyny” w trybie `?mapMock` (bez czytania registry i reminderów). */
export function mockRoutines(): RoutinesDto {
  return {
    routines: [
      {
        id: "reminder:audyt-workspace",
        name: "Audyt workspace",
        kind: "reminder",
        source: "reminder",
        status: "active",
        schedule: { type: "every", n: 1, unit: "m", next: "2027-01-03" },
        days: null,
        tokens: { state: "count", perWeek: 854800 },
        note: null,
        skill: "audyt-workspace",
      },
      {
        id: "registry:code-review",
        name: "Przegląd kodu",
        kind: "skill",
        source: "registry",
        status: "on_demand",
        schedule: { type: "text", text: "na żądanie" },
        days: null,
        tokens: { state: "count", perWeek: 129200 },
        note: null,
        skill: "code-review",
      },
      {
        id: "builtin:szlify-skilli",
        name: "Szlify skilli",
        kind: "app",
        source: "builtin",
        status: "active",
        schedule: { type: "onAppOpen" },
        days: null,
        tokens: { state: "none" },
        note: null,
        skill: null,
      },
      {
        id: "registry:nexus-sync",
        name: "Synchronizacja NEXUS",
        kind: "system",
        source: "registry",
        status: "active",
        schedule: { type: "text", text: "co 5 minut" },
        days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
        tokens: { state: "none" },
        note: "timer systemd",
        skill: null,
      },
      {
        id: "registry:stary-hak",
        name: "Stary hak",
        kind: "hook",
        source: "registry",
        status: "paused",
        schedule: { type: "text", text: "przed poleceniem Bash" },
        days: null,
        tokens: { state: "unknown" },
        note: null,
        skill: null,
      },
    ],
    skipped: 0,
    registryError: false,
    totalTokensPerWeek: 984000,
  };
}
