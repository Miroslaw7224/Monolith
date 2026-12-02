export type AppEntry = {
  id: string;
  name: string;
  url: string;
  port: number;
  icon: string;
  created?: string;
  /** Komenda startu: tylko do wyświetlenia, Monolith jej nie wykonuje. */
  start?: string;
};

export type AppStatus = AppEntry & { running: boolean };
