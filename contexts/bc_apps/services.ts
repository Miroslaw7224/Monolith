import { DomainError, NotFoundError } from "@/lib/errors";
import { resolveAppDir } from "@/lib/launch/app-dir";
import {
  getLaunch,
  launchApp,
  setLaunchReady,
  stopApp as stopLaunched,
} from "@/lib/launch/registry";
import { isPortListening } from "@/lib/ports/probe";
import type { AppEntry, AppStatus } from "./models";
import * as repo from "./repositories";

async function toStatus(entry: AppEntry): Promise<AppStatus> {
  const running = await isPortListening(entry.port);
  if (running) setLaunchReady(entry.id);
  const launch = getLaunch(entry.id);
  return {
    ...entry,
    running,
    startedByMonolith: launch.startedByMonolith,
    starting: launch.starting && !running,
    canStart: entry.dir !== undefined && entry.start !== undefined && resolveAppDir(entry.dir).ok,
    ...(launch.failed && !running ? { launchError: launch.lastLines } : {}),
  };
}

function findApp(id: string): AppEntry {
  const entry = repo.readApps().apps.find((app) => app.id === id);
  if (entry === undefined) throw new NotFoundError("Nie ma takiej aplikacji");
  return entry;
}

export async function listApps(): Promise<{ apps: AppStatus[]; skipped: number }> {
  const { apps, skipped } = repo.readApps();
  return { apps: await Promise.all(apps.map(toStatus)), skipped };
}

/**
 * Uruchamia aplikację z listy `apps.yaml` (komenda i katalog zawsze z vaulta, nigdy od klienta).
 * Gdy port już słucha albo proces już startuje, nie tworzy drugiej kopii.
 */
export async function startApp(id: string): Promise<AppStatus> {
  const entry = findApp(id);
  if (entry.start === undefined || entry.dir === undefined) {
    throw new DomainError("Aplikacja nie ma komendy startu i katalogu w apps.yaml", 400);
  }
  const dir = resolveAppDir(entry.dir);
  if (dir.ok === false)
    throw new DomainError(`Katalog aplikacji jest niedostępny (${dir.reason})`, 400);
  if (!(await isPortListening(entry.port))) launchApp(entry.id, entry.start, dir.path);
  return toStatus(entry);
}

/** Zatrzymuje tylko proces uruchomiony przez Monolith; w innym razie `stopped: false` i nic nie jest zabijane. */
export async function stopApp(id: string): Promise<{ stopped: boolean }> {
  const entry = findApp(id);
  return { stopped: await stopLaunched(entry.id) };
}
