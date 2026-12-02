import type { AppStatus } from "./models";

export type AppDTO = {
  id: string;
  name: string;
  url: string;
  icon: string;
  running: boolean;
  start?: string;
};
export type AppsResponseDTO = { apps: AppDTO[]; skipped: number };

export const toAppDTO = (app: AppStatus): AppDTO => ({
  id: app.id,
  name: app.name,
  url: app.url,
  icon: app.icon,
  running: app.running,
  ...(app.start === undefined ? {} : { start: app.start }),
});

export const toAppsResponseDTO = (list: {
  apps: AppStatus[];
  skipped: number;
}): AppsResponseDTO => ({ apps: list.apps.map(toAppDTO), skipped: list.skipped });
