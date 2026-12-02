import type { AppDTO } from "@/contexts/bc_apps/schemas";

type ApiFetch = (url: string, options?: RequestInit) => Promise<Response>;

/**
 * Zamknięcie zakładki zatrzymuje serwer tylko wtedy, gdy uruchomił go Monolith (`startedByMonolith`).
 * Serwer i tak sprawdza to jeszcze raz; błąd zatrzymania nie blokuje zamknięcia zakładki.
 */
export function closeAndStop(
  open: AppDTO[],
  id: string,
  apiFetch: ApiFetch,
  closeTab: (id: string) => void
): void {
  const app = open.find((a) => a.id === id);
  if (app?.startedByMonolith === true) {
    void apiFetch("/api/apps/" + encodeURIComponent(id) + "/stop", { method: "POST" }).catch(
      () => undefined
    );
  }
  closeTab(id);
}
