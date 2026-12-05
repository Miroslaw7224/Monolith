/** Raz przy starcie aplikacji: zamienia nowe uwagi do skilli w punkty zadania „Szlify skilli”. Błąd nie przerywa startu. */
export async function syncSkillNotesOnStart(): Promise<void> {
  try {
    await fetch("/api/cockpit/skill-notes", { method: "POST" });
  } catch {
    // Brak sieci albo błąd serwera: spróbujemy przy następnym otwarciu aplikacji.
  }
}
