# Uruchamianie serwerów aplikacji z Monolith (etap 2-1) — plan wdrożenia

> **Dla wykonawcy:** wymagany skill: subagent-driven-development (zalecany) albo executing-plans. Kroki mają checkboxy (`- [ ]`). Przed kodem przejdź skill `minimalny-kod` i `test-driven-development`.

**Cel:** zakładka nieuruchomionej aplikacji webowej ma przycisk „Uruchom”; Monolith startuje serwer z komendy w `apps.yaml`, a zamknięcie zakładki zatrzymuje serwer, który sam uruchomił.

**Architektura:** nowy `lib/launch/` (jedyne miejsce z `child_process` do uruchamiania aplikacji): walidacja katalogu i rejestr procesów w `globalThis`. `bc_apps` dostaje `startApp`/`stopApp` oraz dwie trasy. UI w `src/features/app-tabs/` woła je i odpytuje `GET /api/apps`, aż port zacznie słuchać. Przeglądarka wysyła tylko `id`; komendę serwer czyta z `apps.yaml`.

**Stack:** Next 16, TS, `node:child_process` (`spawn`, `detached`), Vitest, Testing Library, i18next.

**Spec:** `docs/superpowers/specs/2026-12-02-uruchamianie-aplikacji-design.md` (zakres 2-1; Czytnik = etap 2-2, osobny plan po spike'u).

## Ograniczenia globalne

- `child_process` wolno importować tylko w `lib/launch/`. Jeśli test architektury lub inny test statyczny wymaga zmiany listy dozwolonych katalogów, zmiana testu idzie **osobnym commitem** (reguła repo; zgoda użytkownika w akceptacji specu), a `CLAUDE.md` (sekcja „Struktura kodu”) dostaje `lib/launch/` w tym samym commicie co ten test.
- UI nigdy nie wysyła komendy ani katalogu: tylko `id` w ścieżce trasy. Serwer czyta wpis z `apps.yaml` (`bc_apps`).
- Trasy zmieniające stan: `POST`, chronione istniejącym `proxy.ts` (`X-Nexus-Client`, lokalny Host); UI woła je przez `apiFetch`.
- Zatrzymujemy tylko procesy z rejestru Monolith (`startedByMonolith`); nigdy po nazwie, porcie ani `pkill`.
- `dir`: `~/…` albo ścieżka bezwzględna, istniejący katalog, w katalogu domowym (po `realpath`), nie `/mnt/…`. Komenda uruchamiana jako `bash -lc <start>` z `cwd = dir`.
- Zatrzymanie: SIGTERM do całej grupy procesów (`process.kill(-pid, …)`), po 5 s SIGKILL, jeśli grupa żyje.
- Limit oczekiwania na port po starcie: 90 s, sprawdzanie co 2 s; bufor wyjścia: ostatnie 10 linii.
- Teksty w i18n PL i EN (test parytetu kluczy). Kod nie woła modelu (BEZP nie dotyczy).
- Istniejące testy zmieniamy tylko tam, gdzie zmienia się zachowanie ze specu; testów nie luzujemy.
- Gałąź `feat/uruchamianie-aplikacji`; commity po polsku z końcówką `Co-Authored-By` z instrukcji sesji. Zmiany w `NEXUS/` (apps.yaml, karta): commit i push od razu.

## Przegląd ryzyk (Review Focus)

1. `POST …/{id}/start` z `id` spoza `apps.yaml` → 404, żaden proces nie powstaje (Task 4).
2. `dir` poza domem, przez `..`, symlink albo `/mnt/…` → odrzucony, żaden proces nie powstaje (Task 2, 4).
3. `stop` dla serwera nieuruchomionego przez Monolith (Design OS, ręcznie włączony Gen Podsum AI) → nic nie jest zabijane (Task 3, 4).
4. Podwójny klik „Uruchom” albo start działającej aplikacji → jeden proces, bez drugiej kopii (Task 3, 4, 5).
5. Komenda kończy się od razu błędem → stan „nie udało się” z ostatnimi liniami wyjścia, a nie wieczne „uruchamianie…” (Task 3, 5).
6. Zamknięcie Monolith → grupy procesów uruchomione przez Monolith są zatrzymane, brak sierot (Task 3).

---

### Task 1: Pola `dir`, `start` i status uruchamiania w `bc_apps`

**Pliki:**

- Modify: `contexts/bc_apps/models.ts`, `contexts/bc_apps/repositories.ts`, `contexts/bc_apps/schemas.ts`
- Modify: `docs/nexus-vault-formaty-yaml.md` (sekcja „Moje aplikacje”)
- Test: `tests/unit/contexts/bc_apps/repositories.test.ts`, `tests/unit/contexts/bc_apps/router.test.ts`

**Interfejsy:**

- Produkuje: `AppEntry.dir?: string`; `AppStatus` (= `AppEntry` + `running`) dostaje `startedByMonolith: boolean`, `starting: boolean`, `canStart: boolean`, `launchError?: string[]`; `AppDTO` dostaje te same pola oraz `dir?: string` (`start?: string` już jest). `toAppDTO` kopiuje `dir`, `launchError` tylko gdy zdefiniowane.
- `canStart`: `true` tylko gdy wpis ma `dir` **i** `start` oraz katalog przechodzi walidację (Task 4 ustawia wartość; w Task 1 `services.listApps` zwraca `false`/`false`/`false`).

- [ ] **Krok 1: testy (czerwone).** `repositories.test.ts`: `reads optional dir` (`dir: ~/projects/Portfolio` → `apps[0].dir === "~/projects/Portfolio"`), `dir blank is undefined`. `router.test.ts`: odpowiedź zawiera `dir`, `startedByMonolith`, `starting`, `canStart`, a `launchError` tylko gdy serwis go zwraca (klucza brak, gdy `undefined`).
- [ ] **Krok 2: uruchom** `npx vitest run tests/unit/contexts/bc_apps` — FAIL.
- [ ] **Krok 3: implementacja** w `models`, `repositories` (`dir: optStr(record.dir)`), `schemas`; w `services.listApps` tymczasowo `startedByMonolith: false, starting: false, canStart: false`.
- [ ] **Krok 4: dokumentacja formatu.** W `docs/nexus-vault-formaty-yaml.md`: `start` to **sama komenda** (np. `npm start`), `dir` katalog roboczy (`~/…`, w katalogu domowym); obie wymagane do uruchamiania z Monolith; bez `dir` pole `start` tylko się wyświetla; Monolith uruchamia komendę wyłącznie po kliknięciu „Uruchom”, przez `bash -lc` w `dir`.
- [ ] **Krok 5: uruchom** `npx vitest run tests/unit/contexts/bc_apps tests/unit/features/home tests/unit/features/app-tabs` — PASS (po rozszerzeniu DTO istniejące testy UI mogą wymagać nowych pól w fixture’ach `APP`; dodaj je, bez zmiany asercji).
- [ ] **Krok 6: commit** `feat(apps): pola dir i status uruchamiania w DTO aplikacji`.

---

### Task 2: Walidacja katalogu aplikacji (`lib/launch/app-dir.ts`)

**Pliki:**

- Create: `lib/launch/app-dir.ts`
- Test: `tests/unit/lib/launch/app-dir.test.ts`

**Interfejsy:**

- Produkuje: `export type AppDirResult = { ok: true; path: string } | { ok: false; reason: "unsupported-path" | "outside-home" | "missing" | "not-a-directory" }` oraz `export function resolveAppDir(dir: string, opts?: { home?: string }): AppDirResult`. Reguły jak `resolveRepoPath` w `lib/git/repo-path.ts`, ale **bez** wymogu `.git`: `~` i `~/…` rozwijane do `home`, ścieżka bezwzględna dozwolona, względna odrzucona (`unsupported-path`), `/mnt/…` odrzucone, po `realpath` musi leżeć w `realpath(home)` (`outside-home`), plik zamiast katalogu → `not-a-directory`.

- [ ] **Krok 1: testy (czerwone)** w katalogu tymczasowym jako `home`: `~/app` istniejący → `ok` z `realpath`; brak → `missing`; plik → `not-a-directory`; `../outside` oraz ścieżka bezwzględna poza `home` → `outside-home`; symlink w `home` do katalogu poza `home` → `outside-home`; `/mnt/c/x` → `unsupported-path`; `relative/dir` i pusty napis → `unsupported-path`.
- [ ] **Krok 2: uruchom** `npx vitest run tests/unit/lib/launch/app-dir.test.ts` — FAIL.
- [ ] **Krok 3: implementacja** `resolveAppDir` (wzoruj się na `lib/git/repo-path.ts`; nie importuj stamtąd prywatnych helperów, skopiuj tylko potrzebną logikę `within`/`inMnt`).
- [ ] **Krok 4: uruchom** ten test — PASS.
- [ ] **Krok 5: commit** `feat(launch): walidacja katalogu aplikacji`.

---

### Task 3: Rejestr procesów (`lib/launch/registry.ts`)

**Pliki:**

- Create: `lib/launch/registry.ts`
- Test: `tests/unit/lib/launch/registry.test.ts` (prawdziwe procesy `bash`, bez mocków `spawn`)

**Interfejsy:**

- Consumes: nic z poprzednich zadań (katalog dostaje już zwalidowany).
- Produkuje:
  - `export type LaunchInfo = { startedByMonolith: boolean; starting: boolean; failed: boolean; lastLines: string[] }`
  - `export function launchApp(id: string, command: string, cwd: string): LaunchInfo` — gdy `id` ma już żywy proces w rejestrze, **nie** startuje drugiego i zwraca bieżący stan; inaczej `spawn("bash", ["-lc", command], { cwd, detached: true, stdio: ["ignore", "pipe", "pipe"] })`, zapis `pid`, bufor ostatnich 10 linii z `stdout` i `stderr`.
  - `export function getLaunch(id: string): LaunchInfo` — `startedByMonolith: true` gdy proces żyje; po jego zakończeniu z kodem ≠ 0 `failed: true` z `lastLines` (do następnego `launchApp` tego `id`); po kodzie 0 wpis znika.
  - `export function setLaunchReady(id: string): void` — wywołuje `services`, gdy port zaczął słuchać: `starting: false`.
  - `export function stopApp(id: string): Promise<boolean>` — `true`, gdy zatrzymano proces z rejestru; `false` (bez zabijania czegokolwiek), gdy `id` nie ma w rejestrze. SIGTERM do `-pid`, po 5 s SIGKILL, jeśli `process.kill(-pid, 0)` nie rzuca; czeka, aż grupa zniknie.
  - `export function killAllLaunched(): void` — synchroniczny SIGTERM do wszystkich grup w rejestrze; rejestrowany raz (`process.once("exit")` i `process.once("SIGTERM")`; w handlerze SIGTERM po sprzątaniu `process.kill(process.pid, "SIGTERM")`, żeby nie połknąć zamknięcia serwera). Rejestr w `globalThis` (np. `Symbol.for("monolith.launch.registry")`), żeby przeżył przeładowanie modułów w dev.

- [ ] **Krok 1: testy (czerwone):** (a) `launchApp` z `sleep 30` w katalogu tymczasowym → `startedByMonolith` i `starting` `true`; (b) drugi `launchApp` tego `id` nie zmienia `pid` (jeden proces); (c) `stopApp` zabija też dziecko: komenda `sleep 31 & wait` — po `await stopApp` `process.kill(childPid, 0)` rzuca `ESRCH` (pid dziecka z `pgrep -P` lub odczytu `/proc`, zbierz w teście); (d) `stopApp` dla nieznanego `id` zwraca `false` i nie dotyka procesu spoza rejestru (uruchom w teście niezależny `spawn("sleep", ["32"])` i sprawdź, że żyje); (e) komenda `echo boom >&2; exit 3` → po krótkim oczekiwaniu `getLaunch` zwraca `failed: true` i `lastLines` zawiera `boom`; (f) `killAllLaunched` zabija grupy z rejestru; (g) bufor: komenda drukująca 25 linii → `lastLines.length === 10` i ostatnia linia to ostatnio wypisana.
- [ ] **Krok 2: uruchom** `npx vitest run tests/unit/lib/launch/registry.test.ts` — FAIL.
- [ ] **Krok 3: implementacja** wg interfejsów; po każdym teście sprzątaj procesy w `afterEach` (`killAllLaunched`), żeby nie zostawiać sierot po testach.
- [ ] **Krok 4: uruchom** ten test — PASS; sprawdź `ps`, że po zakończeniu testów nie ma procesów `sleep 3x`.
- [ ] **Krok 5: uruchom** `npx vitest run tests/unit/architecture.static.test.ts tests/unit/diagnostics-readonly.static.test.ts tests/unit/lib` — jeśli któryś test statyczny pęka z powodu `lib/launch/`, **nie zmieniaj go w tym commicie**: zostaw czerwony, zanotuj nazwę testu i przejdź do kroku 6; zmiana testu idzie osobnym commitem po kroku 7.
- [ ] **Krok 6: commit kodu** `feat(launch): rejestr procesów uruchamianych aplikacji`.
- [ ] **Krok 7 (tylko gdy krok 5 wykazał pęknięcie):** osobny commit `test(architecture): lib/launch jako miejsce child_process` ze zmianą testu i `CLAUDE.md` (dopisz `lib/launch/` do listy katalogów z `child_process`).

---

### Task 4: Serwis, router i trasy `start`/`stop`

**Pliki:**

- Modify: `contexts/bc_apps/services.ts`, `contexts/bc_apps/router.ts`
- Create: `app/api/apps/[id]/start/route.ts`, `app/api/apps/[id]/stop/route.ts`
- Test: `tests/unit/contexts/bc_apps/services.test.ts`, `tests/unit/contexts/bc_apps/router.test.ts`

**Interfejsy:**

- Consumes: `resolveAppDir` (Task 2); `launchApp`, `getLaunch`, `setLaunchReady`, `stopApp` jako `stopLaunched` (Task 3, import z `@/lib/launch/registry`); `isPortListening`; `readApps`.
- Produkuje:
  - `listApps()` wypełnia `startedByMonolith`, `starting`, `launchError`, `canStart` dla każdej aplikacji; `starting` zmienia się na `false` przez `setLaunchReady`, gdy `running` stało się `true`.
  - `export async function startApp(id: string): Promise<AppStatus>` — nieznany `id` → `NotFoundError`; brak `dir`/`start` lub `resolveAppDir` nie-ok → `DomainError("…", 400)` (komunikat po polsku, bez ścieżki systemowej poza `dir` z vaulta); port już słucha → zwraca status bez uruchamiania; w przeciwnym razie `launchApp(id, entry.start, resolved.path)` i zwraca status.
  - `export async function stopApp(id: string): Promise<{ stopped: boolean }>` — nieznany `id` → `NotFoundError`; `stopped` z `stopLaunched(id)` (`false`, gdy Monolith go nie uruchamiał).
  - Router: `postStartApp(request, ctx: { params: Promise<{ id: string }> })` → `NextResponse.json(toAppDTO(status))`; `postStopApp(...)` → `NextResponse.json({ stopped })`; błędy przez `handleServiceError`. Trasy to wyłącznie re-eksporty: `export { postStartApp as POST } from "@/contexts/bc_apps/router";` plus `export const dynamic = "force-dynamic";`.

- [ ] **Krok 1: testy `services` (czerwone; mock `@/lib/launch/registry`, `@/lib/ports/probe`, `@/contexts/bc_apps/repositories`, `@/lib/launch/app-dir`):** nieznany `id` → `NotFoundError` i `launchApp` nie wywołane; wpis bez `dir` → błąd 400, `launchApp` nie wywołane; `resolveAppDir` zwraca `outside-home` → 400, `launchApp` nie wywołane; port słucha → `launchApp` nie wywołane; poprawny wpis, port wolny → `launchApp` wywołane z `("portfolio", "npm start", "/home/x/projects/Portfolio")`; `stopApp` nieznany `id` → `NotFoundError`; `stopApp` zwraca `{ stopped: false }`, gdy rejestr mówi `false`; `listApps` ustawia `canStart: true` tylko dla wpisu z poprawnym `dir` i `start`, a `starting: false` oraz `setLaunchReady` wywołane, gdy port słucha.
- [ ] **Krok 2: testy `router` (czerwone):** `POST start` zwraca DTO z `starting`; `POST stop` zwraca `{ stopped }`; błąd serwisu mapowany (`DomainError` 400 → 400, `NotFoundError` → 404). Test statyczny istniejący (`api-routes-dynamic.static.test.ts`) wymaga `dynamic` w trasach: sprawdź, że przechodzi.
- [ ] **Krok 3: uruchom** `npx vitest run tests/unit/contexts/bc_apps tests/unit/api-routes-dynamic.static.test.ts` — FAIL.
- [ ] **Krok 4: implementacja** serwisu, routera i dwóch tras.
- [ ] **Krok 5: uruchom** te testy oraz `tests/unit/architecture.static.test.ts` — PASS.
- [ ] **Krok 6: commit** `feat(apps): start i stop aplikacji z Monolith`.

---

### Task 5: UI — „Uruchom”, stan startu, zamknięcie zakładki zatrzymuje serwer

**Pliki:**

- Modify: `src/features/app-tabs/tabsState.ts`, `useAppTabs.ts`, `AppFrame.tsx`, `AppShellTabs.tsx`, `src/App.tsx`
- Modify: `src/i18n/locales/pl/shell.ts`, `src/i18n/locales/en/shell.ts`
- Test: `tests/unit/features/app-tabs/tabsState.test.ts`, `AppFrame.test.tsx`, `AppShellTabs.test.tsx`, `useAppTabs.test.tsx`

**Interfejsy:**

- Consumes: `AppDTO` z nowymi polami (Task 1), trasy z Task 4.
- Produkuje:
  - `TabsAction` dostaje `{ type: "refresh"; app: AppDTO }`: podmienia migawkę o tym samym `id` bez zmiany `active` i kolejności; nieznany `id` → ten sam stan. `useAppTabs` zwraca też `refreshApp(app: AppDTO): void`.
  - `AppFrame(props: { app: AppDTO; visible: boolean; apiFetch: ApiFetch; onRefresh(app: AppDTO): void })`. Gdy `app.running` → ramka jak dziś. Gdy nie działa: nazwa, komenda (`<code>`), katalog (`app.dir`), a gdy `app.canStart` przycisk „Uruchom”. Klik: `apiFetch(`/api/apps/${encodeURIComponent(app.id)}/start`, { method: "POST" })`, potem odpytywanie `GET /api/apps` co 2 s (limit 90 s); gdy znaleziona aplikacja ma `running` → `onRefresh(thatApp)`; gdy `launchError` jest ustawione i `starting === false` → komunikat błędu z liniami; po limicie komunikat „nie odpowiada”. W trakcie przycisk zablokowany i napis „Uruchamianie…”. Odpytywanie kończy się przy odmontowaniu komponentu.
  - `AppShellTabs` dostaje i przekazuje `apiFetch` oraz `onRefresh`.
  - `App.tsx`: `closeTab` w `AppShellTabs` to funkcja, która dla zamykanej aplikacji ze `startedByMonolith === true` woła `apiFetch(`/api/apps/${id}/stop`, { method: "POST" })` (bez czekania, błąd ignorowany), a następnie `appTabs.closeTab(id)`; po `onRefresh` z działającą aplikacją migawka zawiera `startedByMonolith: true`.
- Klucze i18n (PL → EN) w `shell.appTabs`: `run` „Uruchom” → „Start”; `starting` „Uruchamianie…” → „Starting…”; `dirLabel` „Katalog:” → „Directory:”; `failed` „Nie udało się uruchomić:” → „Could not start:”; `timeout` „Aplikacja nie odpowiada po 90 s.” → „The app did not respond within 90 s.”; `cannotStart` „Brak komendy startu w apps.yaml.” → „No start command in apps.yaml.”. Klucz `appTabs.startHint` zostaje.

- [ ] **Krok 1: testy `tabsState` (czerwone):** `refresh` podmienia migawkę i nie zmienia `active`; `refresh` nieznanego `id` zwraca ten sam stan.
- [ ] **Krok 2: testy `AppFrame` (czerwone; `apiFetch` jako `vi.fn`, fake timery):** nieaktywna z `canStart` → widać komendę, katalog i przycisk „Uruchom”; bez `canStart` → brak przycisku, widać `cannotStart`; klik wysyła `POST /api/apps/portfolio/start` i pokazuje „Uruchamianie…” z zablokowanym przyciskiem; po 2 s `GET /api/apps` zwraca `running: true` → `onRefresh` wywołane z tą aplikacją; `GET` zwraca `launchError: ["boom"]`, `starting: false` → widać „boom” i brak „Uruchamianie…”; po 90 s bez `running` → komunikat `timeout`; odmontowanie w trakcie odpytywania nie wywołuje już `apiFetch` (podwójny klik: drugi klik przy zablokowanym przycisku nic nie wysyła).
- [ ] **Krok 3: testy `AppShellTabs`/zamknięcia (czerwone):** zamknięcie zakładki aplikacji ze `startedByMonolith: true` wysyła `POST /api/apps/{id}/stop`; zamknięcie aplikacji ze `startedByMonolith: false` nie wysyła nic. Jeśli logika `closeTab` leży w `App.tsx`, wyciągnij ją do małej funkcji w `src/features/app-tabs/` (np. `closeAndStop(app, apiFetch, closeTab)`) i testuj ją.
- [ ] **Krok 4: uruchom** `npx vitest run tests/unit/features/app-tabs` — FAIL.
- [ ] **Krok 5: implementacja** reducera (`refresh`), `useAppTabs`, `AppFrame`, `AppShellTabs`, `App.tsx`, kluczy i18n i CSS przycisku (spójny z `app-tabs.css`, zapasowe wartości zmiennych `var(--x, fallback)` jak w poprzednim etapie).
- [ ] **Krok 6: uruchom** `npx vitest run tests/unit/features tests/unit/i18n tests/unit/desktop-shell.static.test.ts tests/unit/architecture.static.test.ts` — PASS.
- [ ] **Krok 7: commit** `feat(app-tabs): przycisk Uruchom i zatrzymanie serwera przy zamknięciu zakładki`.

---

### Task 6: Wpisy w vaulcie, sprawdzenie na żywo, dokumentacja

**Pliki:**

- Modify: `../NEXUS/Vault/Apps/apps.yaml`, `../NEXUS/Vault/Projects/monolith/index.md`
- Modify: `CLAUDE.md` (jeśli nie zrobione w Task 3), `docs/mockups/karty/cards/01-kokpit.html` (opcjonalnie: przycisk w zakładce)

- [ ] **Krok 1: spike na żywo (przed wpisami w prawdziwym vaulcie)** — tymczasowy vault w katalogu scratchpad z `Apps/apps.yaml`: `portfolio` (`dir: ~/projects/Portfolio`, `start: npm start`, port 8000, `url: http://127.0.0.1:8000`) i drugi wpis „fake-two” z `start: "bash -c 'python3 -m http.server 8101 & python3 -m http.server 8102 & wait'"` (symulacja dwóch części jak Gen Podsum AI), `dir` w katalogu tymczasowym w `~`. `NEXUS_VAULT_PATH=<tymczasowy vault> npx next dev -p 3100 -H 127.0.0.1`, skrypt Playwright jak w poprzednim etapie: klik aplikacji → przycisk „Uruchom” → ramka się ładuje → zamknięcie zakładki → po kilku sekundach port 8000 wolny; dla „fake-two” oba porty 8101 i 8102 wolne po zamknięciu. Sprawdź też: kliknięcie „Uruchom” dla aplikacji, której port już słucha, nie tworzy drugiego procesu; Design OS (3102, start z ikony) po zamknięciu jego zakładki **nadal działa**. Własne procesy testowe zatrzymuj po PID (nie `pkill`), nie ruszaj procesów użytkownika (m.in. jego Gen Podsum AI na 3000/5001).
- [ ] **Krok 2: wpisy w `NEXUS/Vault/Apps/apps.yaml`:** Design OS bez `dir`/`start` do uruchamiania (zostaje startowany z ikony; usuń z niego stary tekst `start`), `gen-podsum-ai` (`dir: ~/projects/Gen_Podsum_AI`, `start: bash start.sh`), `portfolio` (`dir: ~/projects/Portfolio`, `start: npm start`). Commit i push w NEXUS od razu.
- [ ] **Krok 3: karta projektu** `Projects/monolith/index.md` (§ O projekcie): zdanie o przycisku „Uruchom”, zamknięciu zakładki zatrzymującym serwer uruchomiony przez Monolith i `lib/launch/`; commit i push w NEXUS.
- [ ] **Krok 4: pełna weryfikacja:** `/verify build` — „przeszło” tylko gdy tsc, vitest, lint, build mają `exit 0`.
- [ ] **Krok 5: review całej gałęzi** przez `agy` (`--role review`): uwagi o poprawności i bezpieczeństwie (zwłaszcza `lib/launch/`, trasy, sprzątanie procesów); Critical i Important poprawiane testem RED→GREEN.
- [ ] **Krok 6: commit** pozostałych zmian i PR (`gh pr create`, opis z wynikami spike’u i listą decyzji); merge dopiero na polecenie użytkownika.

---

## Samoocena planu

- **Pokrycie specu 2-1:** „Uruchom” i stan startu (Task 5), zamknięcie zakładki zatrzymuje tylko własne serwery (Task 3, 5), `startedByMonolith` w DTO (Task 1, 4), grupa procesów i SIGKILL po 5 s (Task 3), sprzątanie przy zamknięciu Monolith (Task 3), format `dir`/`start` (Task 1, 6), UI wysyła tylko `id` (Task 4), walidacja `dir` (Task 2), podwójny start (Task 3–5), osobny commit testu architektury (Task 3 krok 7), spike na żywo (Task 6).
- **Spójność nazw:** `resolveAppDir`, `launchApp`, `getLaunch`, `setLaunchReady`, `stopApp` (rejestr) i `stopApp` (serwis; w serwisie import jako `stopLaunched`), `startedByMonolith`, `starting`, `canStart`, `launchError`, `refreshApp`.
- **Poza zakresem:** Czytnik i wszystko z „Zakres 2-2” specu.
