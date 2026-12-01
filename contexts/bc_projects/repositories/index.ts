import YAML from "yaml";
import {
  PROJECT_LINK_KEYS,
  PROJECT_TYPES,
  type ProjectLinksInput,
  type ArchiveResult,
  type BugEntry,
  type ChecklistSection,
  type CodeSync,
  type DevlogEntry,
  type GitRange,
  type GitSnapshotResult,
  type IndexRuleSection,
  type Owner,
  type ProjectIndex,
  type ProjectState,
  type ProjectType,
  type RegistryEntry,
  type RepoRulesResult,
  type TaskOp,
  type TasksBoard,
  type VersionToken,
} from "@/contexts/bc_projects/models";
import { ConflictError, DomainError, NotFoundError } from "@/lib/errors";
import {
  commitSubjects,
  commitsByDay,
  commitsInRange,
  commitsSince,
  currentBranch,
  diffStatInRange,
  headSha,
  mergedPrsByDay,
  normalizeSha,
  relationToHead,
  snapshotRepo,
} from "@/lib/git/project-git";
import { readRepoFile, type RepoFileName } from "@/lib/git/repo-file";
import { resolveRepoPath } from "@/lib/git/repo-path";
import { parseFrontmatter } from "@/lib/nexus/frontmatter";
import { getVaultRoot } from "@/lib/nexus/vault-path";
import {
  readVaultFile,
  resolveInsideVault,
  updateVaultFile,
  writeVaultFile,
} from "@/lib/nexus/vault-fs";
import {
  mergeChangelog,
  parseBugs,
  parseChecklist,
  parseDevlog,
  parseSections,
  parseState,
  prependDevlogEntry,
  renderNewProjectFiles,
  serializeState,
  setFrontmatterType,
} from "./markdown";
import { applyTaskOp, extractArchivable, readBoardText } from "./tasks-file";

const REGISTRY = "Projects/_registry.yaml";
const MISSING_PROJECTS_LIST = "Projects/_registry.yaml: brak listy 'projects'";

function text(v: unknown): string {
  return v === undefined || v === null ? "" : String(v).trim();
}

function projectPath(folder: string, name: string): string {
  return folder.replace(/\/?$/, "/") + name;
}

function isPlainMap(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * `owner` z rejestru. Brak, `null` i pusty tekst = `personal`; dokładnie `personal` / `work` (po `trim`) = ta wartość.
 * Wszystko inne (inna pisownia, liczba, bool, lista, mapa) = `work` plus ostrzeżenie: przy ochronie prywatności
 * literówka ma zawężać, nie rozluźniać. Wartości nietekstowe nie przechodzą przez `text()` (`String([work])` dałoby `work`).
 */
function parseOwner(raw: unknown, n: number, warnings: string[]): Owner {
  if (raw === undefined || raw === null) return "personal";
  if (typeof raw === "string") {
    const value = raw.trim();
    if (value === "") return "personal";
    if (value === "personal" || value === "work") return value;
  }
  const shown = typeof raw === "object" ? "(nie tekst)" : String(raw).trim();
  warnings.push(
    `Projects/_registry.yaml: pozycja ${n}: nieznane owner "${shown}", traktuję jako work`
  );
  return "work";
}

export function readRegistry(): {
  entries: RegistryEntry[];
  warnings: string[];
} {
  const file = readVaultFile(REGISTRY);
  if (file === null) {
    return {
      entries: [],
      warnings: ["Brak Projects/_registry.yaml w vaulcie"],
    };
  }

  let doc: unknown;
  try {
    doc = YAML.parse(file.text);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Nie można odczytać pliku ${REGISTRY}: ${reason}`);
  }

  if (!isPlainMap(doc) || !("projects" in doc) || !Array.isArray(doc.projects)) {
    return { entries: [], warnings: [MISSING_PROJECTS_LIST] };
  }

  const entries: RegistryEntry[] = [];
  const warnings: string[] = [];

  doc.projects.forEach((raw, index) => {
    const n = index + 1;
    if (!isPlainMap(raw)) {
      warnings.push(`Projects/_registry.yaml: pozycja ${n} nie jest mapą`);
      return;
    }

    const id = text(raw.id);
    const folder = text(raw.folder);
    if (!id || !folder) {
      warnings.push(`Projects/_registry.yaml: pozycja ${n} bez id lub folder`);
      return;
    }

    const name = text(raw.name) || id;
    const entry: RegistryEntry = {
      id,
      name,
      status: text(raw.status),
      priority: text(raw.priority),
      folder,
      localPath: text(raw.local_path),
      owner: parseOwner(raw.owner, n, warnings),
    };

    const deploy = text(raw.deploy);
    if (deploy) entry.deploy = deploy;
    const github = text(raw.github);
    if (github) entry.github = github;
    const docs = text(raw.docs);
    if (docs) entry.docs = docs;

    entries.push(entry);
  });

  return { entries, warnings };
}

export function readProjectIndex(entry: RegistryEntry): ProjectIndex {
  const rel = projectPath(entry.folder, "index.md");
  const file = readVaultFile(rel);
  if (file === null) {
    return { whereIStopped: null, purpose: null };
  }

  let meta: Record<string, unknown> = {};
  let body = file.text;

  if (file.text.startsWith("---")) {
    const parsed = parseFrontmatter(file.text);
    if (parsed === null) {
      throw new Error(`${rel}: zepsuty frontmatter`);
    }
    meta = parsed.meta;
    body = parsed.body;
  }

  const sections = parseSections(body);
  const whereSection = sections.find((s) => s.heading === "Gdzie skończyłem");
  const whereBody = whereSection?.body.trim() ?? "";

  const purposeSection = sections.find((s) => s.heading === "Po co i dlaczego");
  const purposeBody = purposeSection?.body.trim() ?? "";

  const index: ProjectIndex = {
    whereIStopped: whereBody === "" ? null : whereBody,
    purpose: purposeBody === "" ? null : purposeBody,
  };

  const lastWorked = text(meta.last_worked);
  if (lastWorked) index.lastWorked = lastWorked;
  const stateConfidence = text(meta.state_confidence);
  if (stateConfidence) index.stateConfidence = stateConfidence;
  const type = text(meta.type);
  if ((PROJECT_TYPES as readonly string[]).includes(type)) index.type = type as ProjectType;

  return index;
}

export function readProjectContent(entry: RegistryEntry): {
  tasks: ChecklistSection[];
  bugs: BugEntry[];
} {
  const tasksFile = readVaultFile(projectPath(entry.folder, "tasks.md"));
  const bugsFile = readVaultFile(projectPath(entry.folder, "bugs.md"));

  const tasks =
    tasksFile === null
      ? []
      : parseSections(tasksFile.text).map((s) => ({
          heading: s.heading,
          items: parseChecklist(s.body),
        }));

  const bugs = bugsFile === null ? [] : parseBugs(bugsFile.text);

  return { tasks, bugs };
}

export function readProjectState(entry: RegistryEntry): {
  state: ProjectState | null;
  version: VersionToken | null;
} {
  const rel = projectPath(entry.folder, "state.md");
  const file = readVaultFile(rel);
  if (file === null) return { state: null, version: null };
  return { state: parseState(file.text, rel), version: file.version };
}

export function readDevlog(entry: RegistryEntry): DevlogEntry[] {
  const file = readVaultFile(projectPath(entry.folder, "devlog.md"));
  return file === null ? [] : parseDevlog(file.text);
}

/**
 * Zapis tylko w `Projects/<id>/` (rejestr jest plikiem edytowalnym ręcznie, więc `folder` nie jest zaufany).
 * Najpierw strażnik vaulta (`PathOutsideVaultError`, `WorkAreaBlockedError` mają pierwszeństwo).
 */
function assertWritable(entry: RegistryEntry, rel: string): void {
  resolveInsideVault(getVaultRoot(), rel);
  if (!/^Projects\/(?!\.{1,2}(?:\/|$))[^/]+\/?$/.test(entry.folder)) {
    throw new DomainError(`Zapis tylko w Projects/<id>/ (folder: ${entry.folder})`, 422);
  }
}

/** Zapis `state.md` z kontrolą wersji: niezgodność z `expected` daje `ConflictError` (409). */
export function writeProjectState(
  entry: RegistryEntry,
  state: ProjectState,
  expected: VersionToken | null
): VersionToken {
  const rel = projectPath(entry.folder, "state.md");
  assertWritable(entry, rel);
  return writeVaultFile(rel, serializeState(state), { expected });
}

/** Dopisuje wpis na górze `devlog.md` (tworzy plik); zmiana lokalna, więc ponawiana po konflikcie. */
export async function appendDevlogEntry(
  entry: RegistryEntry,
  devlogEntry: { date: string; title: string; why: string }
): Promise<void> {
  const rel = projectPath(entry.folder, "devlog.md");
  assertWritable(entry, rel);
  await updateVaultFile(rel, (current) => prependDevlogEntry(current, devlogEntry));
}

/** Zmienia tylko linię `type:` w `index.md`; brak pliku to `NotFoundError`. */
export async function writeProjectType(entry: RegistryEntry, type: ProjectType): Promise<void> {
  const rel = projectPath(entry.folder, "index.md");
  assertWritable(entry, rel);
  await updateVaultFile(rel, (current) => {
    if (current === null) throw new NotFoundError(`Brak pliku ${rel}`);
    return setFrontmatterType(current, type);
  });
}

/** Pozycja `projects` w dokumencie rejestru po `id`; błąd, gdy rejestru lub pozycji nie ma. */
function findRegistryItem(doc: YAML.Document, id: string): YAML.YAMLMap {
  const projects = doc.get("projects");
  if (!YAML.isSeq(projects)) throw new DomainError(MISSING_PROJECTS_LIST, 422);
  for (const item of projects.items) {
    if (YAML.isMap(item) && text(item.get("id")) === id) return item;
  }
  throw new NotFoundError(`Brak projektu ${id} w ${REGISTRY}`);
}

/** Bez zawijania długich linii (`deploy:` itp.): zapis ma zmienić tylko to, co zmieniamy. */
const YAML_OUT = { lineWidth: 0 } as const;

/**
 * Zmienia tylko `status` jednej pozycji w `Projects/_registry.yaml` (komentarze i reszta pliku bez zmian).
 * Rejestr jest wspólnym plikiem NEXUS, a nie `Projects/<id>/`, więc nie przechodzi przez `assertWritable`.
 */
export async function writeRegistryStatus(entry: RegistryEntry, status: string): Promise<void> {
  await updateVaultFile(REGISTRY, (current) => {
    if (current === null) throw new NotFoundError(`Brak pliku ${REGISTRY}`);
    const doc = YAML.parseDocument(current);
    findRegistryItem(doc, entry.id).set("status", status);
    return doc.toString(YAML_OUT);
  });
}

/**
 * Ustawia `github` / `deploy` / `docs` jednej pozycji rejestru (pusty napis usuwa klucz); reszta pliku bez zmian.
 * Jak `writeRegistryStatus`: rejestr jest wspólnym plikiem NEXUS, więc nie przechodzi przez `assertWritable`.
 */
export async function writeRegistryLinks(
  entry: RegistryEntry,
  links: ProjectLinksInput
): Promise<void> {
  await updateVaultFile(REGISTRY, (current) => {
    if (current === null) throw new NotFoundError(`Brak pliku ${REGISTRY}`);
    const doc = YAML.parseDocument(current);
    const item = findRegistryItem(doc, entry.id);
    for (const key of PROJECT_LINK_KEYS) {
      const value = links[key];
      if (value === undefined) continue;
      if (value === "") item.delete(key);
      else item.set(key, value);
    }
    return doc.toString(YAML_OUT);
  });
}

/** Wejście do `createProjectFiles`: wpis rejestru bez `owner` (nowy projekt jest zawsze `personal`). */
export type NewProject = Omit<RegistryEntry, "owner">;

/**
 * Tworzy projekt: dopisuje wpis na końcu rejestru (duplikat `id` to `ConflictError`), potem zakłada
 * `Projects/<id>/` z podanymi plikami. Pliki są nowe: istniejący plik to `ConflictError`, bez nadpisania.
 */
export async function createProjectFiles(
  project: NewProject,
  opts: { type?: ProjectType; today: string }
): Promise<void> {
  const entry: RegistryEntry = { ...project, owner: "personal" };
  const files = renderNewProjectFiles(project, opts);
  for (const file of files) assertWritable(entry, projectPath(entry.folder, file.name));
  await updateVaultFile(REGISTRY, (current) => {
    if (current === null) throw new NotFoundError(`Brak pliku ${REGISTRY}`);
    const doc = YAML.parseDocument(current);
    const projects = doc.get("projects");
    if (!YAML.isSeq(projects)) throw new DomainError(MISSING_PROJECTS_LIST, 422);
    const taken = projects.items.some(
      (item) => YAML.isMap(item) && text(item.get("id")) === project.id
    );
    if (taken) throw new ConflictError(`Projekt ${project.id} już jest w rejestrze`);
    const node = doc.createNode({
      id: project.id,
      name: project.name,
      status: project.status,
      priority: project.priority,
      folder: project.folder,
      ...(project.localPath ? { local_path: project.localPath } : {}),
      ...(project.github ? { github: project.github } : {}),
    });
    node.spaceBefore = true;
    projects.add(node);
    return doc.toString(YAML_OUT);
  });
  for (const file of files) {
    writeVaultFile(projectPath(entry.folder, file.name), file.text, { expected: null });
  }
}

function sameVersion(a: VersionToken | null, b: VersionToken | null): boolean {
  if (a === null || b === null) return a === b;
  return a.size === b.size && a.hash === b.hash;
}

/** Tablica zadań z `tasks.md` (brak pliku: puste kolumny i `version: null`). */
export function readProjectBoard(entry: RegistryEntry): TasksBoard {
  const file = readVaultFile(projectPath(entry.folder, "tasks.md"));
  return { ...readBoardText(file?.text ?? null), version: file?.version ?? null };
}

/**
 * Zapis operacji na zadaniu do `tasks.md` z kontrolą wersji (`expected`; `null` = plik ma nie istnieć).
 * Bez ponawiania: operacje po indeksie nie są lokalne, więc zmiana zewnętrzna to `ConflictError` (409).
 */
export function writeProjectTasks(
  entry: RegistryEntry,
  op: TaskOp,
  expected: VersionToken | null,
  ctx: { today: string }
): VersionToken {
  const rel = projectPath(entry.folder, "tasks.md");
  assertWritable(entry, rel);
  const file = readVaultFile(rel);
  if (!sameVersion(file?.version ?? null, expected)) {
    throw new ConflictError(`Plik zmienił się w międzyczasie: ${rel}`);
  }
  const next = applyTaskOp(file?.text ?? null, op, {
    projectName: entry.name,
    today: ctx.today,
  });
  return writeVaultFile(rel, next, { expected });
}

/**
 * Archiwizacja ukończonych zadań do `changelog.md` (spec archiwizacji §4.3).
 * Krok 0: wersja `tasks.md` musi zgadzać się z `expected` (`ConflictError` przed dotknięciem changelogu);
 * brak `tasks.md` albo nic do przeniesienia → `archived: 0` bez zapisu.
 * Krok 1: dopisanie do `changelog.md` (zmiana lokalna, ponawiana po konflikcie; uszkodzony plik to 422).
 * Krok 2: usunięcie tych samych bloków z `tasks.md` z kontrolą wersji (zmiana między krokami to 409).
 * Awaria po kroku 1 zostawia duplikaty w changelogu, nigdy utratę zadań.
 */
export async function archiveDoneTasks(
  entry: RegistryEntry,
  expected: VersionToken | null,
  ctx: { today: string; olderThanDays: number }
): Promise<ArchiveResult> {
  const tasksRel = projectPath(entry.folder, "tasks.md");
  const changelogRel = projectPath(entry.folder, "changelog.md");
  assertWritable(entry, tasksRel);
  assertWritable(entry, changelogRel);
  const file = readVaultFile(tasksRel);
  if (!sameVersion(file?.version ?? null, expected)) {
    throw new ConflictError(`Plik zmienił się w międzyczasie: ${tasksRel}`);
  }
  if (file === null) return { archived: 0, blocks: [] };
  const extracted = extractArchivable(file.text, ctx.today, ctx.olderThanDays);
  if (extracted.text === null || extracted.blocks.length === 0) return { archived: 0, blocks: [] };
  await updateVaultFile(changelogRel, (current) =>
    mergeChangelog(current, extracted.blocks, entry.name)
  );
  writeVaultFile(tasksRel, extracted.text, { expected: file.version });
  return { archived: extracted.blocks.length, blocks: extracted.blocks };
}

// ── źródła paczki kontekstu (etap 1-4) ──────────────────────────────────────────

/** Git projektu tylko do odczytu; ścieżka z rejestru przechodzi `resolveRepoPath` (WSL, dom, bez symlinków). */
export function readGitSnapshot(entry: RegistryEntry): GitSnapshotResult {
  const repo = resolveRepoPath(entry.localPath);
  if (repo.ok === false) return { ok: false, reason: repo.reason };
  return snapshotRepo(repo.path);
}

/** Commity od dnia `day` (`RRRR-MM-DD`) i bieżąca gałąź; `ok: false`, gdy repozytorium jest niedostępne. */
export function readGitActivity(
  entry: RegistryEntry,
  day: string
): { ok: true; commits: number; branch: string | null } | { ok: false } {
  const repo = resolveRepoPath(entry.localPath);
  if (repo.ok === false) return { ok: false };
  const commits = commitsSince(repo.path, day);
  if (commits.ok === false) return { ok: false };
  return { ok: true, commits: commits.count, branch: currentBranch(repo.path) };
}

/** Commity po dniach w zakresie `from`–`to`; `ok: false`, gdy repozytorium jest niedostępne. */
export function readGitHistory(
  entry: RegistryEntry,
  from: string,
  to: string
): { ok: true; days: Record<string, number>; prs: Record<string, number> } | { ok: false } {
  const repo = resolveRepoPath(entry.localPath);
  if (repo.ok === false) return { ok: false };
  const commits = commitsByDay(repo.path, from, to);
  if (commits.ok === false) return { ok: false };
  const prs = mergedPrsByDay(repo.path, from, to);
  return { ok: true, days: commits.days, prs: prs.ok ? prs.prs : {} };
}

const RANGE_COMMITS_MAX = 30;

/** Pełny sha HEAD repo projektu; `null`, gdy repo jest niedostępne albo nie ma commitów. */
export function readHeadSha(entry: RegistryEntry): string | null {
  const repo = resolveRepoPath(entry.localPath);
  if (repo.ok === false) return null;
  const head = headSha(repo.path);
  return head.ok ? head.sha : null;
}

/** Stan karty względem repo dla zapisanego `codeCommit`; git tylko do odczytu. */
export function readCodeSync(entry: RegistryEntry, codeCommit: string): CodeSync {
  const repo = resolveRepoPath(entry.localPath);
  if (repo.ok === false) return { status: "unavailable" };
  const head = headSha(repo.path);
  if (head.ok === false) return { status: "unavailable" };
  const relation = relationToHead(repo.path, codeCommit);
  switch (relation.kind) {
    case "ancestor":
      return relation.ahead === 0
        ? { status: "current", head: head.sha }
        : { status: "behind", ahead: relation.ahead, head: head.sha };
    case "diverged":
      return { status: "diverged", head: head.sha };
    case "missing":
      return { status: "unknown-sha" };
    default:
      return { status: "unavailable" };
  }
}

/**
 * Zakres commitów dla paczki „odśwież kartę”: od `codeCommit` do HEAD, a gdy go brak albo nie jest
 * przodkiem HEAD, ostatnie commity (`baselineLost` mówi, który z tych przypadków zaszedł).
 */
export function readGitRange(entry: RegistryEntry, codeCommit: string | undefined): GitRange {
  const repo = resolveRepoPath(entry.localPath);
  if (repo.ok === false) return { ok: false };
  const head = headSha(repo.path);
  if (head.ok === false) return { ok: false };
  let baseline: string | null = null;
  if (codeCommit !== undefined) {
    const relation = relationToHead(repo.path, codeCommit);
    if (relation.kind === "ancestor") baseline = normalizeSha(codeCommit);
  }
  const commits = commitsInRange(repo.path, baseline, RANGE_COMMITS_MAX);
  if (commits.ok === false) return { ok: false };
  const stat = baseline === null ? null : diffStatInRange(repo.path, baseline);
  return {
    ok: true,
    head: head.sha,
    baseline,
    baselineLost: codeCommit !== undefined && baseline === null,
    commits: commits.lines,
    total: commits.total,
    diffStat: stat !== null && stat.ok ? stat.stat : "",
  };
}

/** Tematy commitów projektu z zakresu `from`–`to` (`RRRR-MM-DD`); brak repo albo błąd gita to `ok: false`. */
export function readGitSubjects(
  entry: RegistryEntry,
  from: string,
  to: string
): { ok: true; subjects: string[] } | { ok: false } {
  const repo = resolveRepoPath(entry.localPath);
  if (repo.ok === false) return { ok: false };
  return commitSubjects(repo.path, from, to);
}

/** Plik `name` z repozytorium projektu, domyślnie `CLAUDE.md` (zwykły plik, do 64 KB). */
export function readRepoRules(
  entry: RegistryEntry,
  name: RepoFileName = "CLAUDE.md"
): RepoRulesResult {
  const repo = resolveRepoPath(entry.localPath);
  if (repo.ok === false) return { ok: false, reason: repo.reason };
  const file = readRepoFile(repo.path, name);
  if (file.ok === false) {
    return { ok: false, reason: file.reason === "missing" ? "no-file" : "unsafe-file" };
  }
  const text = file.text.trim();
  return text === "" ? { ok: false, reason: "no-file" } : { ok: true, text };
}

/** `Projects/<id>/ai-context.md` z vaulta; brak pliku albo pusta treść = `null`. */
export function readAiContext(entry: RegistryEntry): string | null {
  const file = readVaultFile(projectPath(entry.folder, "ai-context.md"));
  const textBody = file?.text.trim() ?? "";
  return textBody === "" ? null : textBody;
}

const INDEX_RULE_HEADINGS = ["Tech Stack", "Architektura", "Pułapki"];

/** Sekcje `Tech Stack`, `Architektura`, `Pułapki` z `index.md` (w kolejności pliku, bez pustych). */
export function readIndexRules(entry: RegistryEntry): IndexRuleSection[] {
  const file = readVaultFile(projectPath(entry.folder, "index.md"));
  if (file === null) return [];
  const body = parseFrontmatter(file.text)?.body ?? file.text;
  return parseSections(body)
    .filter((s) => INDEX_RULE_HEADINGS.includes(s.heading) && s.body !== "")
    .map((s) => ({ heading: s.heading, body: s.body }));
}
