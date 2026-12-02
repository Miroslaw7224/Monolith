import { spawn, type ChildProcess } from "node:child_process";

export type LaunchInfo = {
  startedByMonolith: boolean;
  starting: boolean;
  failed: boolean;
  lastLines: string[];
};

type Entry = {
  child: ChildProcess;
  pid: number;
  starting: boolean;
  exited: boolean;
  stopping: boolean;
  failed: boolean;
  lines: string[];
};

type Holder = { entries: Map<string, Entry>; hooked: boolean };

const MAX_LINES = 10;
const TERM_WAIT_MS = 5000;
const KILL_WAIT_MS = 2000;
const POLL_MS = 100;

// Rejestr w `globalThis`: przeżywa przeładowanie modułów w trybie dev (inaczej serwer „zgubiłby” własne procesy).
const KEY = Symbol.for("monolith.launch.registry");
const holder = ((globalThis as Record<symbol, unknown>)[KEY] ??= {
  entries: new Map<string, Entry>(),
  hooked: false,
}) as Holder;

/** Zmienne serwera Monolith, które nie mogą trafić do cudzej aplikacji (np. `PORT=3100` zająłby jej backend). */
const SERVER_ONLY_ENV = new Set(["PORT", "HOSTNAME", "NODE_ENV", "TURBOPACK", "NEXUS_VAULT_PATH"]);

/**
 * Środowisko uruchamianej aplikacji: środowisko Monolith bez zmiennych serwera Next (`PORT`, `NODE_ENV`,
 * `NEXT_*`, ścieżka vaulta). `BROWSER=none`: serwery deweloperskie (np. Create React App) same otwierają
 * przeglądarkę, a tu ma to zrobić zakładka Monolith.
 */
function appEnv(): NodeJS.ProcessEnv {
  const env: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (SERVER_ONLY_ENV.has(key) || key.startsWith("NEXT_") || key.startsWith("__NEXT")) continue;
    env[key] = value;
  }
  env.BROWSER = "none";
  return env as NodeJS.ProcessEnv;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sygnał do grupy procesów tylko dla prawdziwego pid (> 1): `-pid` z `pid <= 1` trafiłby w init albo w cały system. */
const validPid = (pid: number) => Number.isInteger(pid) && pid > 1;

function signalGroup(pid: number, signal: NodeJS.Signals): void {
  if (!validPid(pid)) return;
  try {
    process.kill(-pid, signal);
  } catch {
    // grupa już nie istnieje
  }
}

function groupAlive(pid: number): boolean {
  if (!validPid(pid)) return false;
  try {
    process.kill(-pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitGone(pid: number, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (!groupAlive(pid)) return true;
    await sleep(POLL_MS);
  }
  return !groupAlive(pid);
}

const alive = (entry: Entry) => !entry.exited;

function info(entry: Entry | undefined): LaunchInfo {
  if (entry === undefined)
    return { startedByMonolith: false, starting: false, failed: false, lastLines: [] };
  if (alive(entry)) {
    return {
      startedByMonolith: true,
      starting: entry.starting,
      failed: false,
      lastLines: [...entry.lines],
    };
  }
  return {
    startedByMonolith: false,
    starting: false,
    failed: entry.failed,
    lastLines: [...entry.lines],
  };
}

/** Synchroniczny SIGTERM do wszystkich grup procesów uruchomionych przez Monolith. */
export function killAllLaunched(): void {
  for (const entry of holder.entries.values()) {
    if (alive(entry)) signalGroup(entry.pid, "SIGTERM");
  }
}

function hookProcessExit(): void {
  if (holder.hooked) return;
  holder.hooked = true;
  process.once("exit", killAllLaunched);
  process.once("SIGTERM", () => {
    killAllLaunched();
    // `once` zdjął nasz handler, więc ponowny sygnał kończy proces normalnie (nie połykamy zamknięcia serwera).
    process.kill(process.pid, "SIGTERM");
  });
}

function pushLines(entry: Entry, chunk: Buffer): void {
  for (const line of chunk.toString("utf8").split(/\r?\n/)) {
    if (line.trim() === "") continue;
    entry.lines.push(line);
    if (entry.lines.length > MAX_LINES) entry.lines.shift();
  }
}

/** Startuje `bash -lc <command>` w `cwd` jako osobną grupę procesów; drugi start tego samego `id` nic nie robi. */
export function launchApp(id: string, command: string, cwd: string): LaunchInfo {
  const existing = holder.entries.get(id);
  if (existing !== undefined && alive(existing)) return info(existing);
  if (existing !== undefined) holder.entries.delete(id);

  hookProcessExit();
  const child = spawn("bash", ["-lc", command], {
    cwd,
    env: appEnv(),
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const entry: Entry = {
    child,
    pid: child.pid ?? -1,
    starting: true,
    exited: false,
    stopping: false,
    failed: false,
    lines: [],
  };
  holder.entries.set(id, entry);
  if (!validPid(entry.pid)) {
    // spawn nie nadał pid (np. brak katalogu): to nieudany start, a nie proces do zatrzymania
    entry.exited = true;
    entry.failed = true;
    pushLines(entry, Buffer.from("Nie udało się uruchomić procesu"));
  }

  child.stdout?.on("data", (chunk: Buffer) => pushLines(entry, chunk));
  child.stderr?.on("data", (chunk: Buffer) => pushLines(entry, chunk));
  child.once("error", (err) => {
    entry.exited = true;
    entry.failed = true;
    pushLines(entry, Buffer.from(err.message));
  });
  child.once("exit", () => {
    entry.exited = true;
  });
  child.once("close", (code) => {
    entry.exited = true;
    const current = holder.entries.get(id);
    if (entry.failed) return;
    if (code === 0 || entry.stopping) {
      if (current === entry) holder.entries.delete(id);
    } else {
      entry.failed = true;
    }
  });
  return info(entry);
}

export function getLaunch(id: string): LaunchInfo {
  return info(holder.entries.get(id));
}

/** Port aplikacji zaczął słuchać: koniec stanu „uruchamianie”. */
export function setLaunchReady(id: string): void {
  const entry = holder.entries.get(id);
  if (entry !== undefined) entry.starting = false;
}

/** Zatrzymuje wyłącznie proces z rejestru; `false`, gdy Monolith go nie uruchamiał (nic nie jest zabijane). */
export async function stopApp(id: string): Promise<boolean> {
  const entry = holder.entries.get(id);
  if (entry === undefined || !alive(entry)) return false;
  entry.stopping = true;
  signalGroup(entry.pid, "SIGTERM");
  if (!(await waitGone(entry.pid, TERM_WAIT_MS))) {
    signalGroup(entry.pid, "SIGKILL");
    await waitGone(entry.pid, KILL_WAIT_MS);
  }
  if (holder.entries.get(id) === entry) holder.entries.delete(id);
  return true;
}
