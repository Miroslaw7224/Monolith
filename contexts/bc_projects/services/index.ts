import {
  NOW_LIMIT,
  type BrainFileResult,
  type ContextPack,
  type CodeSync,
  type ContextPackRole,
  type Freshness,
  type NewProjectInput,
  type ProjectLinksInput,
  type ProjectStatusChange,
  type GitActivity,
  type DoneTasks,
  type GitHistory,
  type GitSubjects,
  type NowTask,
  type Owner,
  type Project,
  type ProjectState,
  type ProjectType,
  type ProjectWithContent,
  type RegistryEntry,
  type TaskOp,
  type TasksBoard,
  type VersionToken,
} from "@/contexts/bc_projects/models";
import {
  appendDevlogEntry,
  createProjectFiles,
  readAiContext,
  readCodeSync,
  readDevlog,
  readGitActivity,
  readGitHistory,
  readGitRange,
  readGitSnapshot,
  readGitSubjects,
  readHeadSha,
  readIndexRules,
  readProjectBoard,
  readProjectContent,
  readProjectIndex,
  readProjectState,
  readRegistry,
  readRepoRules,
  writeProjectState,
  writeRegistryLinks,
  writeRegistryStatus,
  writeProjectTasks,
  archiveDoneTasks,
  writeProjectType,
} from "@/contexts/bc_projects/repositories";
import { ConflictError, DomainError, NotFoundError } from "@/lib/errors";
import { enrichBugs } from "./bugs";
import {
  composeContextPack,
  OWNER_WORK_WARNING,
  REPO_REASON_TEXT,
  type PackRules,
} from "./context-pack";

export const STALE_AFTER_DAYS = 14;

/** Id wpisu rejestru, którego repozytorium trzyma globalny `CLAUDE.global.md`. */
export const NEXUS_PROJECT_ID = "nexus";

/**
 * Treść `CLAUDE.global.md` z repozytorium projektu `nexus`.
 * Brak wpisu, repo lub pliku to `missing`; plik niebezpieczny (symlink, za duży) to `unsafe`.
 */
export function readBrainFile(): BrainFileResult {
  const entry = readRegistry().entries.find((e) => e.id === NEXUS_PROJECT_ID);
  if (entry === undefined) return { ok: false, reason: "missing" };
  const result = readRepoRules(entry, "CLAUDE.global.md");
  if (result.ok === true) return { ok: true, text: result.text };
  return { ok: false, reason: result.reason === "unsafe-file" ? "unsafe" : "missing" };
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/** `YYYY-MM-DD…` jako UTC ms; `null` dla braku, złego formatu i nieistniejącej daty kalendarzowej. */
function utcOf(value: string | undefined): number | null {
  if (!value) return null;
  const m = DATE_RE.exec(value);
  if (!m) return null;
  const y = Number(m[1]);
  const month = Number(m[2]);
  const d = Number(m[3]);
  const utc = Date.UTC(y, month - 1, d);
  const probe = new Date(utc);
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== d) return null;
  return utc;
}

export function freshness(lastWorked: string | undefined, today: Date): Freshness {
  const utc = utcOf(lastWorked);
  if (utc === null) return "unknown";
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const days = (todayUtc - utc) / 86_400_000;
  return days <= STALE_AFTER_DAYS ? "fresh" : "stale";
}

/**
 * Data pracy nad projektem: nowsza z `last_worked` (index.md) i `updated` (state.md), po pierwszych
 * 10 znakach. Niepoprawna data jest pomijana; gdy żadna nie jest poprawna, zwraca `lastWorked`.
 */
export function effectiveLastWorked(
  lastWorked: string | undefined,
  stateUpdated: string | undefined
): string | undefined {
  const a = utcOf(lastWorked);
  const b = utcOf(stateUpdated);
  if (a !== null && b !== null) return b > a ? stateUpdated : lastWorked;
  if (b !== null) return stateUpdated;
  return lastWorked;
}

function statusRank(status: string): number {
  if (status === "active") return 0;
  if (status === "done") return 2;
  return 1;
}

/** Data `YYYY-MM-DD` do sortowania; śmieciowy `last_worked` traktujemy jak brak daty. */
function sortDate(p: Project): string | undefined {
  return p.lastWorked && DATE_RE.test(p.lastWorked) ? p.lastWorked.slice(0, 10) : undefined;
}

export function sortProjects(projects: Project[]): Project[] {
  return [...projects].sort((a, b) => {
    const rankDiff = statusRank(a.status) - statusRank(b.status);
    if (rankDiff !== 0) return rankDiff;
    const aDate = sortDate(a);
    const bDate = sortDate(b);
    if (aDate && bDate) {
      const dateDiff = bDate.localeCompare(aDate);
      if (dateDiff !== 0) return dateDiff;
    } else if (aDate && !bDate) {
      return -1;
    } else if (!aDate && bDate) {
      return 1;
    }
    return a.name.localeCompare(b.name, "pl");
  });
}

export function listProjects(today: Date = new Date()): {
  projects: Project[];
  warnings: string[];
} {
  const { entries, warnings: registryWarnings } = readRegistry();
  const warnings = [...registryWarnings];
  const projects: Project[] = [];

  for (const entry of entries) {
    try {
      const index = readProjectIndex(entry);
      let stateUpdated: string | undefined;
      try {
        stateUpdated = readProjectState(entry).state?.updated;
      } catch (err) {
        warnings.push(`${entry.id}: ${err instanceof Error ? err.message : String(err)}`);
      }
      projects.push({
        ...entry,
        ...index,
        freshness: freshness(effectiveLastWorked(index.lastWorked, stateUpdated), today),
      });
    } catch (err) {
      warnings.push(`${entry.id}: ${err instanceof Error ? err.message : String(err)}`);
      projects.push({
        ...entry,
        whereIStopped: null,
        purpose: null,
        freshness: "unknown",
      });
    }
  }

  return { projects: sortProjects(projects), warnings };
}

/**
 * Niezakończone zadania `[now::]` ze wszystkich projektów rejestru (bez limitu 3: ten dotyczy
 * tablicy jednego projektu). Błąd jednego `tasks.md` to ostrzeżenie; błąd rejestru leci wyżej.
 */
/** `type` z `index.md` projektu; błąd odczytu indeksu nie przerywa listy zadań (rodzaj wtedy z samego `owner`). */
function typeOf(entry: RegistryEntry): ProjectType | undefined {
  try {
    return readProjectIndex(entry).type;
  } catch {
    return undefined;
  }
}

export function listNowTasks(): { tasks: NowTask[]; warnings: string[] } {
  const { entries, warnings: registryWarnings } = readRegistry();
  const warnings = [...registryWarnings];
  const tasks: NowTask[] = [];
  for (const entry of entries) {
    try {
      const seen = new Map<string, number>();
      const type = typeOf(entry);
      for (const task of readProjectBoard(entry).now) {
        if (task.done) continue;
        const occurrence = seen.get(task.text) ?? 0;
        seen.set(task.text, occurrence + 1);
        tasks.push({
          projectId: entry.id,
          projectName: entry.name,
          owner: entry.owner,
          kind: projectKind(entry.owner, type),
          companyData: hasCompanyData(entry.owner, type),
          priority: entry.priority,
          text: task.text,
          occurrence,
        });
      }
    } catch (err) {
      warnings.push(`${entry.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { tasks, warnings };
}

/**
 * Indeks `occurrence`-tego (od 0) niezakończonego zadania „Teraz” o danym tekście; brak = ConflictError.
 * Kokpit nie zna indeksu ani wersji pliku, więc wskazuje zadanie tekstem i numerem wśród identycznych.
 */
function findNowIndex(board: TasksBoard, text: string, occurrence: number): number {
  let seen = 0;
  for (let i = 0; i < board.now.length; i++) {
    const t = board.now[i];
    if (t.done || t.text !== text) continue;
    if (seen === occurrence) return i;
    seen++;
  }
  throw new ConflictError("Zadanie zmieniło się w pliku");
}

/** Oznacza zadanie z kolumny „Teraz” jako zrobione (wskazane tekstem i numerem wystąpienia). */
export async function completeNowTask(
  projectId: string,
  text: string,
  occurrence = 0,
  now: Date = new Date()
): Promise<void> {
  const entry = findEntry(projectId);
  const board = readProjectBoard(entry);
  const index = findNowIndex(board, text, occurrence);
  await applyTaskOp(projectId, { op: "toggle", column: "now", index, text }, board.version, now);
}

/**
 * Podmienia tekst zadania z kolumny „Teraz” (wskazanego jak w `completeNowTask`); reszta pliku zostaje
 * bajt w bajt. Zwraca numer wystąpienia nowego tekstu (ile niezakończonych zadań o nim stoi wcześniej).
 */
export async function rewriteNowTask(
  projectId: string,
  text: string,
  newText: string,
  occurrence = 0,
  now: Date = new Date()
): Promise<number> {
  const entry = findEntry(projectId);
  const board = readProjectBoard(entry);
  const index = findNowIndex(board, text, occurrence);
  await applyTaskOp(
    projectId,
    { op: "edit", column: "now", index, text, newText },
    board.version,
    now
  );
  return board.now.slice(0, index).filter((t) => !t.done && t.text === newText).length;
}

/**
 * Aktywność gita (commity dziś, gałąź) projektów rejestru, których repozytorium jest dostępne.
 * Niedostępne repo albo błąd jednego projektu go pomijają; błąd rejestru leci wyżej.
 */
export function listGitActivity(today: Date = new Date()): GitActivity[] {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const result: GitActivity[] = [];
  for (const entry of readRegistry().entries) {
    try {
      const activity = readGitActivity(entry, day);
      if (activity.ok) {
        result.push({
          projectId: entry.id,
          branch: activity.branch,
          commitsToday: activity.commits,
        });
      }
    } catch {
      // jeden zepsuty projekt nie wyłącza pozostałych
    }
  }
  return result;
}

/**
 * Commity po dniach (`from`–`to` włącznie) projektów rejestru z dostępnym repozytorium.
 * Niedostępne repo albo błąd jednego projektu go pomijają; błąd rejestru leci wyżej.
 */
export function listGitHistory(from: string, to: string): GitHistory[] {
  const result: GitHistory[] = [];
  for (const entry of readRegistry().entries) {
    try {
      const history = readGitHistory(entry, from, to);
      if (history.ok) {
        result.push({
          projectId: entry.id,
          name: entry.name,
          days: history.days,
          prs: history.prs,
        });
      }
    } catch {
      // jeden zepsuty projekt nie wyłącza pozostałych
    }
  }
  return result;
}

/**
 * Tematy commitów po projektach (zakres `from`–`to` włącznie) z dostępnym repozytorium.
 * Błąd jednego projektu go pomija; błąd rejestru leci wyżej.
 */
export function listGitSubjects(from: string, to: string): GitSubjects[] {
  const result: GitSubjects[] = [];
  for (const entry of readRegistry().entries) {
    try {
      const res = readGitSubjects(entry, from, to);
      if (res.ok) result.push({ projectId: entry.id, name: entry.name, subjects: res.subjects });
    } catch {
      // jeden zepsuty projekt nie wyłącza pozostałych
    }
  }
  return result;
}

/**
 * Zamknięte zadania (`done` z `doneDate` w `from`–`to` włącznie) ze wszystkich czterech kolumn
 * tablicy projektu. Zadanie bez końcowej daty ` — RRRR-MM-DD` nie ma `doneDate`, więc go nie ma.
 */
export function listDoneTasksInWindow(from: string, to: string): DoneTasks[] {
  const result: DoneTasks[] = [];
  for (const entry of readRegistry().entries) {
    try {
      const board = readProjectBoard(entry);
      const tasks = [...board.blockers, ...board.now, ...board.next, ...board.icebox]
        .filter((t) => t.done && t.doneDate !== undefined && t.doneDate >= from && t.doneDate <= to)
        .map((t) => t.text);
      if (tasks.length > 0) result.push({ projectId: entry.id, name: entry.name, tasks });
    } catch {
      // jeden zepsuty projekt nie wyłącza pozostałych
    }
  }
  return result;
}

function findEntry(id: string): RegistryEntry {
  const entry = readRegistry().entries.find((e) => e.id === id);
  if (!entry) {
    throw new NotFoundError(`Nie ma projektu o id ${id}`);
  }
  return entry;
}

/** Stan karty względem repo. Bez `code_commit` nie dotykamy gita (`no-baseline`). */
function codeSyncOf(entry: RegistryEntry, state: ProjectState | null): CodeSync {
  const sha = state?.codeCommit;
  if (!sha) return { status: "no-baseline" };
  // Ręcznie wpisany śmieć (literówka) nie jest sha: `unknown-sha` zostawia przycisk naprawy w UI.
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) return { status: "unknown-sha" };
  return readCodeSync(entry, sha);
}

export function getCodeSync(id: string): CodeSync {
  const entry = findEntry(id);
  return codeSyncOf(entry, readProjectState(entry).state);
}

/** Stany wszystkich projektów po `id`; błąd jednego projektu daje `unavailable` tylko dla niego. */
export function listCodeSync(): Record<string, CodeSync> {
  const out: Record<string, CodeSync> = {};
  for (const entry of readRegistry().entries) {
    try {
      out[entry.id] = codeSyncOf(entry, readProjectState(entry).state);
    } catch {
      out[entry.id] = { status: "unavailable" };
    }
  }
  return out;
}

export function getProject(id: string, today: Date = new Date()): ProjectWithContent {
  const entry = findEntry(id);
  const index = readProjectIndex(entry);
  const content = readProjectContent(entry);
  const { state, version } = readProjectState(entry);
  const devlog = readDevlog(entry);
  const board = readProjectBoard(entry);
  return {
    ...entry,
    ...index,
    ...content,
    bugs: enrichBugs(content.bugs, board, today),
    board,
    state,
    stateVersion: version,
    devlog,
    freshness: freshness(effectiveLastWorked(index.lastWorked, state?.updated), today),
    codeSync: codeSyncOf(entry, state),
  };
}

/** Pierwsze dostępne źródło zasad: `ai-context.md` → `CLAUDE.md` z repo → sekcje `index.md`. */
function pickRules(entry: RegistryEntry, warnings: string[]): PackRules | null {
  const aiContext = readAiContext(entry);
  if (aiContext !== null) return { source: "ai-context.md", text: aiContext };

  const repoRules = readRepoRules(entry);
  if (repoRules.ok === false) {
    if (repoRules.reason === "unsafe-file") {
      warnings.push("CLAUDE.md pominięty (symlink, zbyt duży lub nie jest zwykłym plikiem)");
    }
  } else {
    return { source: "CLAUDE.md", text: repoRules.text };
  }

  const sections = readIndexRules(entry);
  if (sections.length === 0) return null;
  return {
    source: "index.md",
    text: sections.map((s) => `### ${s.heading}\n\n${s.body}`).join("\n\n"),
  };
}

/** Jedno miejsce sprawdzenia dla funkcji, które nie mogą obejmować danych etatu (przyszłe AI lokalne, eksport). */
export function isWorkProject(entry: Pick<RegistryEntry, "owner">): boolean {
  return entry.owner === "work";
}

/** Rodzaj projektu do koloru i znacznika: `type` z `index.md`, a gdy go brak, z `owner` (`work` → etat). */
export function projectKind(owner: Owner, type?: ProjectType): ProjectType {
  return type ?? (owner === "work" ? "etat" : "wlasny");
}

/**
 * Czy pokazywać „Dane z firmy” i ostrzeżenie w paczce: `owner: work` albo etykieta `type: etat`.
 * Nie jest to blokada: blokady (Mapa, Notatki, przyszłe AI i eksport) zostają przy `isWorkProject`
 * (tylko `owner`, spec rodzajów D3). Ta sama reguła jest w `toSummaryDto` (`schemas.ts`), bo `services`
 * nie importuje `schemas`; zgodność pilnuje wspólna tabela `projectKindCases.ts`.
 */
export function hasCompanyData(owner: Owner, type?: ProjectType): boolean {
  return owner === "work" || type === "etat";
}

/**
 * Paczka kontekstu dla agenta (spec etapu 1-4): Markdown z zasadami, Save State, gitem, zadaniami,
 * bugami i devlogiem w budżecie tokenów. Tylko odczyt; brak jednego źródła nie przerywa składania.
 */
export function buildContextPack(
  id: string,
  today: Date = new Date(),
  role: ContextPackRole = "full"
): ContextPack {
  const entry = findEntry(id);
  const project = getProject(id, today);
  const warnings: string[] = hasCompanyData(entry.owner, project.type) ? [OWNER_WORK_WARNING] : [];

  const git = readGitSnapshot(entry);
  if (git.ok === false) {
    warnings.push(`Kod: repozytorium niedostępne (${REPO_REASON_TEXT[git.reason]})`);
  }

  return composeContextPack({
    project,
    lastWorked: effectiveLastWorked(project.lastWorked, project.state?.updated),
    rules: pickRules(entry, warnings),
    git,
    warnings,
    role,
    range: role === "refresh" ? readGitRange(entry, project.state?.codeCommit) : undefined,
  });
}

export type StateInput = {
  branch: string;
  env: string;
  blocker: string;
  nextStep: string;
  links: string[];
  milestone: string;
  milestoneDue?: string;
  /** Wersja `state.md` z ostatniego odczytu; `null` = plik ma nie istnieć (tworzenie). */
  version: VersionToken | null;
};

export type DevlogInput = { title: string; why: string };

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function localDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function localDateTime(d: Date): string {
  return `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export async function saveState(
  id: string,
  input: StateInput,
  now: Date = new Date()
): Promise<ProjectWithContent> {
  const entry = findEntry(id);
  const current = readProjectState(entry).state;
  writeProjectState(
    entry,
    {
      branch: input.branch,
      env: input.env,
      blocker: input.blocker,
      nextStep: input.nextStep,
      links: input.links,
      milestone: input.milestone,
      milestoneDue: input.milestoneDue,
      updated: localDateTime(now),
      notes: current?.notes ?? "",
      codeCommit: current?.codeCommit,
    },
    input.version
  );
  return getProject(id, now);
}

const SHA_FORMAT = /^[0-9a-f]{7,40}$/;
const EMPTY_STATE: ProjectState = {
  branch: "",
  env: "",
  blocker: "",
  nextStep: "",
  links: [],
  milestone: "",
  notes: "",
};

/**
 * Zapisuje w `state.md` tylko `code_commit` (nie ustawia `updated`: potwierdzenie sha nie jest pracą
 * nad projektem i nie może maskować `stale`). Bez `commit` bierze HEAD. Commit musi być równy HEAD
 * albo jego przodkiem. Brak `state.md` tworzy plik z pustymi polami; zmiana pliku w międzyczasie
 * daje `ConflictError`.
 */
export async function markCodeSynced(
  id: string,
  commit?: string,
  today: Date = new Date()
): Promise<ProjectWithContent> {
  const entry = findEntry(id);
  if (commit !== undefined && !SHA_FORMAT.test(commit)) {
    throw new DomainError("Zły sha commita (oczekiwano 7–40 znaków szesnastkowych)", 422);
  }
  const target = commit ?? readHeadSha(entry);
  if (target === null) {
    throw new DomainError("Repozytorium projektu jest niedostępne albo nie ma commitów", 422);
  }
  const sync = readCodeSync(entry, target);
  if (sync.status !== "current" && sync.status !== "behind") {
    throw new DomainError(
      `Commit ${target.slice(0, 7)} nie jest równy HEAD ani jego przodkiem w repozytorium projektu`,
      422
    );
  }
  const { state, version } = readProjectState(entry);
  writeProjectState(entry, { ...(state ?? EMPTY_STATE), codeCommit: target }, version);
  return getProject(id, today);
}

export async function addDevlogEntry(
  id: string,
  input: DevlogInput,
  now: Date = new Date()
): Promise<ProjectWithContent> {
  const entry = findEntry(id);
  await appendDevlogEntry(entry, { date: localDate(now), title: input.title, why: input.why });
  return getProject(id, now);
}

export async function setProjectType(
  id: string,
  type: ProjectType,
  today: Date = new Date()
): Promise<ProjectWithContent> {
  const entry = findEntry(id);
  await writeProjectType(entry, type);
  return getProject(id, today);
}

/** Ustawia `status` w rejestrze (`active` ↔ `paused`); reszta pliku rejestru bez zmian. */
export async function setProjectStatus(
  id: string,
  status: ProjectStatusChange,
  today: Date = new Date()
): Promise<ProjectWithContent> {
  const entry = findEntry(id);
  await writeRegistryStatus(entry, status);
  return getProject(id, today);
}

/** Ustawia linki projektu (`github`, `deploy`, `docs`) w rejestrze; pusty napis usuwa link. */
export async function setProjectLinks(
  id: string,
  links: ProjectLinksInput,
  today: Date = new Date()
): Promise<ProjectWithContent> {
  const entry = findEntry(id);
  await writeRegistryLinks(entry, links);
  return getProject(id, today);
}

const POLISH_ASCII: Record<string, string> = { ł: "l", Ł: "l" };

/** `id` projektu z nazwy: małe litery ASCII, cyfry i `-`; `null`, gdy nic nie zostaje. */
export function slugifyProjectName(name: string): string | null {
  const slug = name
    .replace(/[łŁ]/g, (c) => POLISH_ASCII[c])
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug === "" ? null : slug;
}

/**
 * Nowy projekt w rejestrze: `status: active`, `folder: Projects/<id>/`, szkielet `index.md`, `tasks.md`, `bugs.md`.
 * `id` z nazwy; zajęte `id` to 409. Kodu projektu nie dotykamy (`localPath` tylko trafia do rejestru).
 */
export async function createProject(
  input: NewProjectInput,
  today: Date = new Date()
): Promise<ProjectWithContent> {
  const id = slugifyProjectName(input.name);
  if (id === null) throw new DomainError("Nazwa projektu musi zawierać litery lub cyfry", 422);
  await createProjectFiles(
    {
      id,
      name: input.name,
      status: "active",
      priority: input.priority,
      folder: `Projects/${id}/`,
      localPath: input.localPath,
      ...(input.github ? { github: input.github } : {}),
    },
    { ...(input.type ? { type: input.type } : {}), today: localDate(today) }
  );
  return getProject(id, today);
}

function sameVersion(a: VersionToken | null, b: VersionToken | null): boolean {
  if (a === null || b === null) return a === b;
  return a.size === b.size && a.hash === b.hash;
}

/**
 * Operacja na zadaniu z tablicy `tasks.md`. Reguły: wersja pliku i zgodność `text` pod indeksem (409),
 * limit zadań w „Teraz”, ukończone zadanie nie trafia do „Teraz”, ruch do tej samej kolumny (422).
 * Błędy wykrywamy przed zapisem. Data ukończenia to dzień z `now` (ustawia serwer).
 */
export async function applyTaskOp(
  id: string,
  op: TaskOp,
  version: VersionToken | null,
  now: Date = new Date()
): Promise<ProjectWithContent> {
  const entry = findEntry(id);
  const board = readProjectBoard(entry);
  if (!sameVersion(board.version, version)) {
    throw new ConflictError("Plik zadań zmienił się w międzyczasie");
  }

  if (op.op === "add") {
    if (op.column === "now" && board.now.length >= NOW_LIMIT) {
      throw new DomainError(`Limit ${NOW_LIMIT} zadań w kolumnie Teraz`, 422);
    }
  } else {
    const task = board[op.column][op.index];
    if (task === undefined || task.text !== op.text) {
      throw new ConflictError("Zadanie zmieniło się w pliku");
    }
    if (op.op === "move") {
      if (op.to === op.column) throw new DomainError("Zadanie jest już w tej kolumnie", 422);
      if (op.to === "now") {
        if (task.done) throw new DomainError("Ukończone zadanie nie może trafić do Teraz", 422);
        if (board.now.length >= NOW_LIMIT) {
          throw new DomainError(`Limit ${NOW_LIMIT} zadań w kolumnie Teraz`, 422);
        }
      }
    }
  }

  writeProjectTasks(entry, op, version, { today: localDate(now) });
  return getProject(id, now);
}

/**
 * Archiwizuje ukończone zadania starsze niż `olderThanDays` do `Projects/<id>/changelog.md`
 * (kroki i błędy: `archiveDoneTasks`). Dzień odniesienia to dzień serwera z `now`.
 * Zwraca świeży stan projektu i liczbę przeniesionych zadań (0 = nic się nie zmieniło).
 */
export async function archiveDone(
  id: string,
  version: VersionToken | null,
  olderThanDays: number,
  now: Date = new Date()
): Promise<{ project: ProjectWithContent; archived: number }> {
  const entry = findEntry(id);
  const result = await archiveDoneTasks(entry, version, {
    today: localDate(now),
    olderThanDays,
  });
  return { project: getProject(id, now), archived: result.archived };
}
