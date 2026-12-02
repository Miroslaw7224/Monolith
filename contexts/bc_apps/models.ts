export type AppEntry = {
  id: string;
  name: string;
  url: string;
  port: number;
  icon: string;
  created?: string;
  /** Komenda startu (np. `npm start`); uruchamiana przez Monolith tylko po kliknięciu „Uruchom”, razem z `dir`. */
  start?: string;
  /** Katalog roboczy komendy startu (`~/…` albo ścieżka bezwzględna w katalogu domowym). */
  dir?: string;
};

export type AppStatus = AppEntry & {
  running: boolean;
  /** Proces tej aplikacji uruchomił Monolith (tylko takie wolno mu zatrzymać). */
  startedByMonolith: boolean;
  starting: boolean;
  /** Wpis ma `dir` i `start`, a katalog przechodzi walidację. */
  canStart: boolean;
  /** Ostatnie linie wyjścia, gdy uruchomiony proces zakończył się błędem. */
  launchError?: string[];
};
