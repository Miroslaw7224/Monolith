export type Owner = "personal" | "work";

export type ClusterGroup = "projects" | "knowledge" | "ai2030" | "skills";

/** Skupisko = płat na globusie: projekt, AI-2030, kategoria Wiedzy albo Skille (placeholder). */
export type MapCluster = {
  id: string;
  label: string;
  group: ClusterGroup;
  /** Liczba notatek w skupisku. */
  size: number;
  projectId?: string;
  owner?: Owner;
  /** D13: placeholder (Skille), bez punktów. */
  soon?: boolean;
};

/** Notatka = punkt na globusie. `id` to ścieżka względem Vault bez `.md`. */
export type MapNode = {
  id: string;
  label: string;
  cluster: string;
  links: number;
  /** Wszystkie kategorie notatki Wiedzy (pierwsza wyznacza skupisko); poza Wiedzą []. */
  categories: string[];
  type?: string;
  /** Liczba słów treści (rozmiar punktu w nowej mapie). */
  words: number;
};

/** Ulubiony zasób jako heks pierścienia Narzędzia (O7); `url` tylko http(s). */
export type MapTool = { id: string; label: string; url: string };

/** Skill z Arsenału w zakresie potrzebnym Mapie (mapowany w `services`, bo cudzego `models` importować nie wolno). */
export type SkillSource = {
  slug: string;
  name: string;
  summary: string;
  category?: string;
  deployed: { project: string }[];
};

export type MapSkill = { slug: string; name: string; summary: string; projects: string[] };

/** Heks pierścienia Skille (S1): kategoria skilli. `projects` = waga = liczba skilli kategorii w projekcie. */
export type MapSkillGroup = {
  id: string;
  label: string;
  skills: MapSkill[];
  projects: { id: string; weight: number }[];
};

/** Fragment notatki dla panelu nowej mapy; plik projektu etatowego nie oddaje treści. */
/** `body`: pełna treść markdown (bez frontmattera) do podglądu w modalu; `null` dla plików projektów etatowych. */
export type MapNotePreview = {
  id: string;
  excerpt: string | null;
  body: string | null;
  hidden?: "work";
};

/** `link`: notatka–notatka (para nieskierowana, `from` < `to`); `project`: notatka Wiedzy → id projektu. */
export type MapEdge = { from: string; to: string; weight: number; type: "link" | "project" };

export type MapClusterEdge = { from: string; to: string; weight: number };

export type MapTiles = {
  neurons: { total: number; knowledge: number; ai2030: number; projects: number };
  dependencies: number;
};

export type MapGraph = {
  clusters: MapCluster[];
  nodes: MapNode[];
  edges: MapEdge[];
  clusterEdges: MapClusterEdge[];
  tiles: MapTiles;
  tools: MapTool[];
  skills: MapSkillGroup[];
  /** Mózg (globalny `CLAUDE.md`); `null` = plik niedostępny, brak pola = graf sprzed mózgu. */
  brain?: MapBrain | null;
  warnings: string[];
};

/** Cel wskazany przez mózg; projekt firmowy to sam `id` (jak S10). */
export type BrainLink =
  | { kind: "project"; id: string }
  | { kind: "skill"; slug: string; groupId: string }
  | { kind: "note"; id: string }
  | { kind: "leaf"; label: string };

/** Stała etykieta pliku mózgu w DTO: nigdy ścieżka z `$HOME`. */
export const BRAIN_PATH_LABEL = "NEXUS/CLAUDE.global.md" as const;
export type MapBrain = { path: typeof BRAIN_PATH_LABEL; links: BrainLink[] };
/** Najwięcej liści (plików spoza mapy) wokół ikony mózgu. */
export const BRAIN_MAX_LEAVES = 24;

/** Agent po dopasowaniu i filtrze prywatności (D9). Nigdy nie niesie `cwd`. */
export type Agent = {
  address: string;
  label: string;
  state: string;
  status?: string;
  projectId?: string;
  where?: string;
};

/** Projekt z rejestru w zakresie potrzebnym Mapie (z `bc_projects/services`). */
export type ProjectRef = { id: string; name: string; localPath: string; owner: Owner };

/** Notatka z vaulta przed złożeniem grafu. */
export type RawNote = {
  /** Względem Vault, bez `.md`. */
  path: string;
  area: "knowledge" | "ai2030" | "project";
  /** Tylko `area: "project"`. */
  projectId?: string;
  title: string;
  /** Tylko Wiedza: pierwsza kategoria (małe litery). */
  category?: string;
  /** Tylko Wiedza: pole `projects:` z frontmattera. */
  projects: string[];
  /** Cele wikilinków z treści, z duplikatami. */
  links: string[];
  /** Tylko Wiedza: wszystkie kategorie (małe litery), pierwsza = `category`; poza Wiedzą []. */
  categories: string[];
  /** Pole `type:` z frontmattera. */
  type?: string;
  /** Liczba słów treści bez frontmattera. */
  words: number;
};

/** Surowe dane z vaulta, przed złożeniem grafu. */
export type MapSources = {
  /** Id projektów z każdej linii `**Używają:**` w `tech-stack-wspolny.md`. */
  sharedSections: string[][];
  notes: RawNote[];
  warnings: string[];
};

export const SKILLS_CLUSTER_ID = "skille";
export const AI2030_CLUSTER_ID = "ai-2030";
export const OTHER_CATEGORY = "inne";
export const MIN_CATEGORY_NOTES = 3;
export const MAX_CLUSTER_EDGES = 40;
export const knowledgeClusterId = (category: string): string => `knowledge:${category}`;
export const OTHER_SKILL_CATEGORY = "inne";
export const skillGroupId = (category: string): string => `skill:${category}`;

/** Użycie jednego skilla w oknie (z logów Claude Code); `slug` = wpis Arsenału albo `null` dla skilla spoza niego. */
export type SkillUsage = { name: string; slug: string | null; uses: number; tokens: number };
export type SkillsUsage = { days: 7 | 30; items: SkillUsage[]; warnings: number };

// ── Rutyny (widok „Rutyny”) ───────────────────────────────────────────────────

export type RoutineKind = "app" | "system" | "hook" | "skill" | "reminder";
export type RoutineStatus = "active" | "on_demand" | "paused";
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** Wpis z `Routines/routines.yaml` (rutyny, których aplikacja sama nie widzi). */
export type RegistryEntry = {
  id: string;
  name: string;
  kind: RoutineKind;
  schedule: string | null;
  days: Weekday[] | null;
  status: RoutineStatus;
  skill: string | null;
  model: boolean | null;
  note: string | null;
};

export type RoutineRegistry = { entries: RegistryEntry[]; skipped: number; error: boolean };

/** Tokeny rutyny: liczba (z logów skilla), „bez modelu” albo „nieznane” (nie zgadujemy). */
export type RoutineTokens =
  | { state: "count"; perWeek: number }
  | { state: "none" }
  | { state: "unknown" };

export type RoutineSchedule =
  | { type: "every"; n: number; unit: "d" | "w" | "m"; next: string }
  | { type: "onAppOpen" }
  | { type: "text"; text: string };

export type Routine = {
  id: string;
  name: string;
  kind: RoutineKind;
  source: "reminder" | "builtin" | "registry";
  status: RoutineStatus;
  schedule: RoutineSchedule;
  days: Weekday[] | null;
  tokens: RoutineTokens;
  note: string | null;
  skill: string | null;
};

export type Routines = {
  items: Routine[];
  skipped: number;
  registryError: boolean;
  totalTokensPerWeek: number;
};
