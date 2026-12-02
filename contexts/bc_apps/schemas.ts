import type { AppStatus } from "./models";

export type AppDTO = {
  id: string;
  name: string;
  url: string;
  icon: string;
  running: boolean;
  start?: string;
  dir?: string;
  startedByMonolith: boolean;
  starting: boolean;
  canStart: boolean;
  launchError?: string[];
};
export type AppsResponseDTO = { apps: AppDTO[]; skipped: number };

export const toAppDTO = (app: AppStatus): AppDTO => ({
  id: app.id,
  name: app.name,
  url: app.url,
  icon: app.icon,
  running: app.running,
  startedByMonolith: app.startedByMonolith,
  starting: app.starting,
  canStart: app.canStart,
  ...(app.start === undefined ? {} : { start: app.start }),
  ...(app.dir === undefined ? {} : { dir: app.dir }),
  ...(app.launchError === undefined ? {} : { launchError: app.launchError }),
});

export const toAppsResponseDTO = (list: {
  apps: AppStatus[];
  skipped: number;
}): AppsResponseDTO => ({ apps: list.apps.map(toAppDTO), skipped: list.skipped });
