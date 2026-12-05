# Uwagi do skilli: plan wdrożenia (etapy 1-3)

> **Dla wykonawcy:** REQUIRED SUB-SKILL: `executing-plans` (natywnie, w tej sesji) albo `subagent-driven-development`. Kroki mają `- [ ]`.
> **Pomocnicy (reguła projektu):** testy, lint, tsc i build zleca się cursorowi (`/verify`), review diffa i szukanie w wielu plikach agy
> (`scripts/ask-helper.sh`, skill `pomocnicy-hc`). Implementuje, commituje i decyduje Claude. Nie zlecać: zmian reguł globalnych i zapisu danych.

**Cel:** Claude sam zapisuje słabe punkty skilli do `uwagi.md`, a Monolith przy pierwszym otwarciu danego dnia zamienia nowe uwagi w punkty
zadania ogólnego „Szlify skilli”.

**Architektura:** `bc_arsenal` czyta i oznacza uwagi (repozytorium + serwis), `bc_tasks` dostaje „znajdź otwarte zadanie po tytule” i „dopisz
punkty do checklisty”, `bc_cockpit` składa całość i wystawia `POST /api/cockpit/skill-notes`; `src/App.tsx` woła trasę raz przy montowaniu.

**Stack:** Next.js, TypeScript, zod, vitest; vault przez `lib/nexus/vault-fs.ts`. Bez modelu (BEZP nie dotyczy).

**Spec:** `docs/superpowers/specs/2026-12-05-uwagi-skilli-design.md` (czytać razem z planem).

## Global Constraints

- Kierunek: `route.ts` → `router` → `services` → `repositories` → `lib/nexus`; `services` nie importuje `lib/nexus`; kontekst woła cudzy tylko przez jego `services`.
- `bc_cockpit` woła `bc_arsenal` i `bc_tasks`; `bc_arsenal` nie woła `bc_tasks`.
- Zmiany testu architektury (`tests/unit/architecture.static.test.ts`) tylko osobnym commitem; pękający test naprawia się kodem.
- Testy zapisu tylko na `setupTempVault()` (`tests/unit/helpers/tempVault.ts`); prawdziwy vault ruszamy wyłącznie w Zadaniu 7.
- Stały tytuł zadania: `Szlify skilli`. Otwarte = status `todo` lub `in_progress`. Zadanie ogólne = `project` puste.
- Kolejność zapisu: najpierw zadanie, potem znacznik „zgłoszone”; dedup po tekście punktu.
- Komentarze i teksty po polsku; commity z `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`; `tsconfig.json` nie do commita.
- Nowy skrypt = `chmod +x` ORAZ `git update-index --chmod=+x` (tu nie dotyczy, bez skryptów).

## Review Focus

- Dwa jednoczesne `POST` (dwie karty): druga nie dubluje punktów.
- Błąd zapisu zadania: znacznik nie jest ustawiany, uwaga wraca następnego dnia.
- Błąd po zapisie zadania, przed znacznikiem: ponowna próba nie dubluje punktu (dedup po tekście).
- `uwagi.md` w folderze skilla bez `skill.md`: też czytany.
- Linia w `uwagi.md` w złym formacie: pomijana, reszta pliku nietknięta bajtowo.
- Brak nowych uwag: żadnego zadania ani zapisu.
- Zadanie „Szlify skilli” ma status `done`/`deferred`/`to_review`: powstaje nowe, stare nietknięte.
- Błąd trasy nie blokuje startu aplikacji.

## Format `uwagi.md` (decyzja planu)

Jedna linia na uwagę: `- [ ] RRRR-MM-DD — treść` (nowa) albo `- [x] RRRR-MM-DD — treść` (zgłoszona do zadania). Treść: co, kiedy, zawsze/nigdy,
powód, w jednym zdaniu. Inne linie (nagłówki, puste, tekst) są ignorowane i zostają bajtowo.

---

### Task 1: Format i reguła zbierania (etap 1)

**Files:**

- Modify: `docs/nexus-vault-formaty-yaml.md` (nowa sekcja „Uwagi do skilli: `Arsenal/Skills/<slug>/uwagi.md`”)
- Modify (po zgodzie użytkownika): `~/.claude/CLAUDE.md`, sekcja „Uwagi do skilli w trakcie innej pracy”

**Interfaces:** Produces: format linii powyżej (czyta go Task 2).

- [ ] **Step 1:** Dopisz do `docs/nexus-vault-formaty-yaml.md` sekcję z formatem linii, znaczeniem `[ ]`/`[x]`, regułą „`skill-refinement` usuwa tylko wchłonięte linie”.
- [ ] **Step 2:** Przygotuj dokładne brzmienie nowej reguły globalnej: Claude **sam** zapisuje słaby punkt (cztery sytuacje ze specu) jedną linią w formacie
      powyżej do `NEXUS/Vault/Arsenal/Skills/<slug>/uwagi.md`, bez przerywania zadania; użytkownik zgłaszający uwagę nadal oznacza ten sam zapis.
- [ ] **Step 3: Zgoda.** Pokaż użytkownikowi pełne brzmienie (diff `~/.claude/CLAUDE.md`) i czekaj na „tak”. Bez zgody nie edytuj pliku (Kodeks).
- [ ] **Step 4:** Po zgodzie zastosuj zmianę. Sprawdź `git diff` / odczyt pliku.
- [ ] **Step 5: Commit** (tylko plik z repo): `docs: format uwagi.md skilli`.

### Task 2: Odczyt i oznaczanie uwag (`bc_arsenal`)

**Files:**

- Modify: `contexts/bc_arsenal/models.ts`, `contexts/bc_arsenal/repositories/skills.ts`, `contexts/bc_arsenal/services.ts`
- Test: `tests/unit/contexts/bc_arsenal/skillNotes.test.ts`

**Interfaces:**

- Produces (`models.ts`): `type SkillNote = { slug: string; date: string; text: string; reported: boolean }`.
- Produces (`repositories/skills.ts`): `readSkillNoteFiles(): { slug: string; text: string }[]` (każdy `Arsenal/Skills/<slug>/uwagi.md`, także bez `skill.md`);
  `markNotesReported(slug: string, texts: string[]): Promise<void>` (zmienia `[ ]` na `[x]` tylko w liniach o danym tekście, reszta pliku bajtowo, przez `updateVaultFile`).
- Produces (`services.ts`): `parseSkillNotes(slug: string, text: string): SkillNote[]`; `listNewSkillNotes(): SkillNote[]` (tylko `reported === false`);
  `markSkillNotesReported(notes: SkillNote[]): Promise<void>`.

- [ ] **Step 1: Testy (czerwone):** `parseSkillNotes` czyta `[ ]` i `[x]`, ignoruje linie spoza formatu; `listNewSkillNotes` zwraca tylko nowe, także z folderu bez `skill.md`;
      `markSkillNotesReported` zmienia tylko wskazane linie i zostawia resztę pliku bajtowo (porównanie z literałem, na `setupTempVault()`).
- [ ] **Step 2:** Uruchom: `npx vitest run tests/unit/contexts/bc_arsenal/skillNotes.test.ts`; oczekiwane: FAIL (brak funkcji).
- [ ] **Step 3:** Zaimplementuj sygnatury powyżej; odczyt wzoruj na `readSkillFiles` (`listVaultFilesRecursive`, wzorzec `^Arsenal/Skills/([^/]+)/uwagi\.md$`).
- [ ] **Step 4:** Uruchom test; oczekiwane: PASS. Potem `/verify` (cursor): tsc, vitest, lint z `exit 0`.
- [ ] **Step 5: Commit:** `feat(arsenal): odczyt i oznaczanie uwag do skilli`.

### Task 3: Szukanie i dopisywanie do zadania (`bc_tasks`)

**Files:**

- Modify: `contexts/bc_tasks/repositories/tasks.ts`, `contexts/bc_tasks/services.ts`
- Test: `tests/unit/contexts/bc_tasks/skillChecklist.test.ts`

**Interfaces:**

- Produces (`repositories/tasks.ts`): `findOpenTaskByTitle(title: string): Promise<Task | null>` (status `todo`/`in_progress`; najstarsze po `created_at`, remis i brak daty po `id`);
  `appendChecklistItems(taskId: string, items: string[]): Promise<void>` (dopisuje `- [ ] <item>` do `description`, pomija element, którego linia już jest; reszta opisu bez zmian; 404 gdy brak zadania).
- Produces (`services.ts`): te same dwie funkcje jako cienkie wywołania `repositories`.

- [ ] **Step 1: Testy (czerwone):** wybiera najstarsze otwarte; pomija `done`/`deferred`/`to_review`; `null` gdy brak; `appendChecklistItems` dopisuje, nie dubluje przy drugim wywołaniu, zachowuje istniejący opis.
- [ ] **Step 2:** Uruchom test; oczekiwane: FAIL.
- [ ] **Step 3:** Zaimplementuj w `repositories` (tam wolno `lib/nexus/task-line.ts`), dopisek do `description` w jednym `edit` (jak `updateTask`), bez ręcznych ucieczek.
- [ ] **Step 4:** Uruchom test; PASS. `/verify`.
- [ ] **Step 5: Commit:** `feat(tasks): szukanie otwartego zadania po tytule i dopisywanie punktów checklisty`.

### Task 4: Zadanie dzienne w Kokpicie (`bc_cockpit`)

**Files:**

- Modify: `contexts/bc_cockpit/services.ts`, `contexts/bc_cockpit/schemas.ts`, `contexts/bc_cockpit/router.ts`
- Create: `app/api/cockpit/skill-notes/route.ts` (tylko `export { postSkillNotes as POST } from "@/contexts/bc_cockpit/router"; export const dynamic = "force-dynamic";`)
- Test: `tests/unit/contexts/bc_cockpit/skillNotesSync.test.ts`

**Interfaces:**

- Consumes: `listNewSkillNotes`, `markSkillNotesReported` (Task 2), `findOpenTaskByTitle`, `appendChecklistItems`, `createTask` (Task 3 i istniejące).
- Produces (`services.ts`): `syncSkillNotes(): Promise<{ added: number; created: boolean }>`; blokada w procesie (drugie równoległe wywołanie czeka lub zwraca `{ added: 0, created: false }`).
- Produces (`schemas.ts`): `SkillNotesSyncDto = { added: number; created: boolean }`, `toSkillNotesSyncDto`. `router.ts`: `postSkillNotes(): Promise<NextResponse>` (z `handleServiceError`).

- [ ] **Step 1: Testy (czerwone):** brak uwag → `{0,false}`, brak zapisu; uwagi + otwarte zadanie → punkty `- [ ] <slug>: <treść>` dopisane, `created: false`; brak otwartego → nowe zadanie
      `Szlify skilli` z `due_date` = dziś, `status: todo`, bez projektu; drugi `sync` → `{0,false}`; symulowany błąd zapisu zadania → znacznik nieustawiony; dwa równoległe wywołania → punkty raz.
- [ ] **Step 2:** Uruchom test; FAIL.
- [ ] **Step 3:** Zaimplementuj `syncSkillNotes` w kolejności: zadanie, potem znacznik. Trasa i DTO jak istniejące (`app/api/cockpit/pinned/route.ts`).
- [ ] **Step 4:** Uruchom test; PASS. `tests/unit/api-routes-dynamic.static.test.ts` i `architecture.static.test.ts` zielone (nie zmieniać ich w tym commicie). `/verify`.
- [ ] **Step 5: Commit:** `feat(cockpit): synchronizacja uwag do skilli w zadaniu Szlify skilli`.

### Task 5: Wywołanie przy starcie aplikacji

**Files:** Modify: `src/App.tsx`; Test: `tests/unit/features/app/skillNotesStartup.test.tsx` (lokalizację dopasuj do istniejących testów `App`).

**Interfaces:** Consumes: `POST /api/cockpit/skill-notes` (Task 4). UI importuje z kontekstu tylko `schemas`.

- [ ] **Step 1: Test (czerwony):** po zamontowaniu `App` wywołany jest jeden `fetch("/api/cockpit/skill-notes", { method: "POST" })`; odrzucony `fetch` nie przerywa renderu.
- [ ] **Step 2:** Uruchom test; FAIL.
- [ ] **Step 3:** Dodaj `useEffect` z pustą tablicą zależności, wywołanie `fetch` z `.catch(() => {})`; bez UI i bez komunikatów.
- [ ] **Step 4:** Test PASS; `/verify`.
- [ ] **Step 5: Commit:** `feat(app): synchronizacja uwag do skilli przy starcie`.

### Task 6: Przegląd i integracja

- [ ] **Step 1:** Zleć agy `--role review` przegląd diffa gałęzi (`git diff origin/main..HEAD`) pod kątem listy Review Focus; wnioski to hipotezy, sprawdź w kodzie.
- [ ] **Step 2:** Pełne `npm run test:run`, `npx tsc --noEmit`, `npm run lint` (przez `/verify`); `git checkout tsconfig.json`.
- [ ] **Step 3:** Przed PR: `git fetch origin main`, `gh pr view`, opis PR z listą decyzji; push i merge tylko na zgodę użytkownika.

### Task 7: Ręczny test na `zz-test-uwagi` i miernik (etap 3)

Wymaga **osobnego potwierdzenia użytkownika** przed startem (wyjątek od ZAPIS-1 ze specu).

- [ ] **Step 1:** Utwórz `NEXUS/Vault/Arsenal/Skills/zz-test-uwagi/skill.md` z jednym celowo nieaktualnym krokiem (np. polecenie, które nie istnieje).
- [ ] **Step 2:** W osobnej sesji poproś Claude o zadanie według tego skilla (ścieżka do `skill.md` w prompcie). Oczekiwane: Claude dopisuje linię do `zz-test-uwagi/uwagi.md` w formacie z planu.
- [ ] **Step 3:** Otwórz Monolith (nowy dzień lub po restarcie): w Zadaniach jest „Szlify skilli” z punktem `zz-test-uwagi: …` (na prawdziwym vaulcie: ten sam wpis trzeba potem usunąć z `tasks.md` przez aplikację).
- [ ] **Step 4:** Sprzątanie: usuń cały folder `zz-test-uwagi/` i punkt/zadanie testowe; `git status` w NEXUS ma być czysty.
- [ ] **Step 5:** Miernik: dodaj zadanie osobiste „Miernik uwag skilli” na dzień za dwa tygodnie (liczba punktów, `[x]`, `> odrzucone`).

## Self-Review

Spec: etap 1 (Task 1), etap 2 (Tasks 2-5), etap 3 (Task 7), recenzja (Task 6); etap 4 poza planem (osobny spec). Zmiana `skill-refinement` wykonana wcześniej (`7cd24aa` w NEXUS).
Typy spójne: `SkillNote`, `syncSkillNotes`, `SkillNotesSyncDto`, `findOpenTaskByTitle`, `appendChecklistItems` używane tak samo we wszystkich zadaniach.
