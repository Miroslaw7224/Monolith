import { isPortListening } from "@/lib/ports/probe";
import type { AppStatus } from "./models";
import * as repo from "./repositories";

export async function listApps(): Promise<{ apps: AppStatus[]; skipped: number }> {
  const { apps, skipped } = repo.readApps();
  const withStatus = await Promise.all(
    apps.map(async (app) => ({ ...app, running: await isPortListening(app.port) }))
  );
  return { apps: withStatus, skipped };
}
