# Kokpit: pasek „Moje aplikacje” (etap B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na Kokpicie rząd „Moje aplikacje” z ikonami i kropką stanu; klik otwiera adres w Chrome; skrypt ikony z pulpitu startuje Design OS razem z Monolith.

**Architecture:** Nowy kontekst `contexts/bc_apps/` tylko czyta `Vault/Apps/apps.yaml`. Status to próba połączenia TCP z `127.0.0.1:<port>` (nowa mała funkcja w `lib/ports/`). UI woła `GET /api/apps` i otwiera adres istniejącym `openExternal` (`POST /api/browser/open`). Start Design OS to blok w `scripts/prod/start-prod.sh`.

**Tech Stack:** Next.js (app router), TypeScript, zod, Vitest, bash.

**Spec:** `docs/superpowers/specs/2026-12-02-kokpit-moje-aplikacje-design.md` (etap A: `2026-12-02-design-os-design.md`).

## Global Constraints

- `url` tylko `http://` lub `https://` na `127.0.0.1` lub `localhost`.
- Limit próby połączenia ok. 300 ms; brak pliku `Vault/Apps/apps.yaml` = pusta lista.
- Testy i próbne zapisy tylko na `setupTempVault()` (`tests/unit/helpers/tempVault.ts`), nigdy na prawdziwym vaulcie (ZAPIS-1).
- `bc_apps` nie pisze do vaulta i nie uruchamia procesów (`child_process` poza `lib/*` zabroniony).
- UI (`src/**`) importuje z kontekstu tylko `schemas`. `app/api/apps/route.ts` to tylko re-eksport handlera.
- Teksty UI w i18n PL i EN (test parytetu kluczy: `tests/unit/i18n/parity.test.ts`).
- Szara kropka: ikona nieaktywna, klik nic nie robi; podpowiedź „nie działa: uruchom z ikony Monolith”.
- Design OS: `next start -p 3102 -H 127.0.0.1` z `~/projects/Brain_7224/DesignOS`; brak katalogu, brak builda lub błąd tylko loguje ostrzeżenie; zamknięcie Monolith zatrzymuje też Design OS.
- Zmiana testu architektury (`tests/unit/architecture.static.test.ts`), jeśli będzie potrzebna, to osobny commit.
- Gałąź: `feat/kokpit-moje-aplikacje` z `main`. Commity kończą się linią `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- `apps.yaml` z wpisem o obcym hoście (`http://example.com`): pomijany z licznikiem, nie trafia do UI (Task 2).
- Wpis bez `id`/`name`/`url`/`port`, port nie-liczbowy lub spoza 1–65535, powtórzone `id`: pomijany z licznikiem (Task 2).
- Port, który nie odpowiada lub gubi pakiety: odpowiedź `false` po ok. 300 ms, bez wiszącego gniazda (Task 1).
- `GET /api/apps` zawodzi: rząd się nie pokazuje, Kokpit działa dalej (Task 3).
- Brak katalogu `DesignOS`, brak builda albo zajęty port 3102: start Monolith nie przerywa się i nie startuje drugiej kopii (Task 4).

---

## Task 1: Próba połączenia z portem

**Files:**

- Create: `lib/ports/probe.ts`
- Test: `tests/unit/lib/ports/probe.test.ts`

**Interfaces:**

- Produces: `isPortListening(port: number, opts?: { host?: string; timeoutMs?: number }): Promise<boolean>` (domyślnie `host: "127.0.0.1"`, `timeoutMs: 300`).

- [ ] **Step 1: Napisz testy** (prawdziwy serwer `net.createServer` na porcie 0):
  - `returns true for a listening port` (serwer słucha, `isPortListening(port)` → `true`);
  - `returns false for a closed port` (zamknij serwer, ten sam port → `false`);
  - `returns false when connection does not finish within timeoutMs` (host `10.255.255.1`, `timeoutMs: 50`, wynik `false` w czasie < 500 ms; jeśli sieć odrzuca od razu, wynik też `false`).
- [ ] **Step 2:** `npx vitest run tests/unit/lib/ports/probe.test.ts`. Oczekiwane: FAIL (brak modułu).
- [ ] **Step 3: Zaimplementuj `isPortListening`** w `lib/ports/probe.ts` przez `node:net` `createConnection`; `connect` → `true`, `error` lub `timeout` → `false`; zawsze `socket.destroy()`. Nigdy nie rzuca.
- [ ] **Step 4:** ten sam test. Oczekiwane: PASS.
- [ ] **Step 5: Commit** `feat(ports): isPortListening (próba połączenia z jednym portem)`.

## Task 2: Kontekst `bc_apps` i trasa `GET /api/apps`

**Files:**

- Create: `contexts/bc_apps/{models,schemas,repositories,services,router}.ts`, `app/api/apps/route.ts`
- Test: `tests/unit/contexts/bc_apps/{repositories,services,router}.test.ts`

**Interfaces:**

- Consumes: `readList(rel, listKey)` z `lib/nexus/yaml-store`; `str`, `optStr` z `lib/nexus/record-helpers`; `isPortListening` (Task 1); `handleServiceError` z `lib/http/apiError`.
- Produces:
  - `models.ts`: `AppEntry = { id: string; name: string; url: string; port: number; icon: string; created?: string }`.
  - `repositories.ts`: `readApps(): { apps: AppEntry[]; skipped: number }` (plik `Apps/apps.yaml`, klucz `apps`).
  - `services.ts`: `listApps(): Promise<{ apps: Array<AppEntry & { running: boolean }>; skipped: number }>`; statusy sprawdzane równolegle (`Promise.all`).
  - `schemas.ts`: `AppDTO = { id; name; url; icon; running: boolean }`, `AppsResponseDTO = { apps: AppDTO[]; skipped: number }`, `toAppsResponseDTO(...)`.
  - `router.ts`: `getApps(): Promise<NextResponse>`.
  - `app/api/apps/route.ts`: `export { getApps as GET } from "@/contexts/bc_apps/router"; export const dynamic = "force-dynamic";`.

- [ ] **Step 1: Napisz testy repozytorium** (`setupTempVault()`, zapis `Apps/apps.yaml` w kopii):
  - `missing file gives empty list` → `{ apps: [], skipped: 0 }`;
  - `reads valid entry` (Design OS, `http://127.0.0.1:3102`, `3102`, `🎨`);
  - `skips entry with foreign host` (`http://example.com:3102`) → `skipped: 1`;
  - `skips entry with missing fields, bad port (0, 70000, "abc") and duplicate id` → każdy liczy się w `skipped`;
  - `accepts localhost and https`.
- [ ] **Step 2: Napisz testy serwisu** (mock `isPortListening` przez `vi.mock("@/lib/ports/probe")`): `running` zgodne ze statusem portu dla dwóch aplikacji.
- [ ] **Step 3: Napisz test routera**: `getApps()` zwraca 200 i JSON zgodny z `AppsResponseDTO`; gdy serwis rzuca, odpowiedź idzie przez `handleServiceError`.
- [ ] **Step 4:** `npx vitest run tests/unit/contexts/bc_apps`. Oczekiwane: FAIL.
- [ ] **Step 5: Zaimplementuj pięć plików i trasę.** `repositories.ts`: port przyjmuje liczbę lub napis cyfr (`Number`, `Number.isInteger`, 1–65535); walidacja URL przez `new URL` (protokół `http:`/`https:`, `hostname` ∈ {`127.0.0.1`, `localhost`}); `icon` przycięte, domyślnie pierwszy znak `name`.
- [ ] **Step 6:** testy z kroku 4 PASS oraz `npx vitest run tests/unit/architecture.static.test.ts tests/unit/api-routes-dynamic.static.test.ts`. Oczekiwane: PASS bez zmian testów.
- [ ] **Step 7: Commit** `feat(apps): kontekst bc_apps i GET /api/apps (lista z vaulta + status portu)`.

## Task 3: Rząd „Moje aplikacje” na Kokpicie

**Files:**

- Create: `src/features/home/AppsRow.tsx`
- Modify: `src/features/home/HomeView.tsx` (wstawić `<AppsRow apiFetch={apiFetch} />` w `<header className="kok-head">` pod `kok-sub`, w lewej kolumnie), `src/features/home/home.css`, `src/i18n/locales/pl/home.ts`, `src/i18n/locales/en/home.ts`
- Test: `tests/unit/features/home/AppsRow.test.tsx`

**Interfaces:**

- Consumes: `AppsResponseDTO` z `contexts/bc_apps/schemas`; `openExternal(url)` z `src/lib/openExternal`; `useT`.
- Produces: `AppsRow({ apiFetch }: { apiFetch: (url: string, options?: RequestInit) => Promise<Response> })`. Klucze i18n w `home:apps.*`: `label` („Moje aplikacje” / „My apps”), `down` („nie działa: uruchom z ikony Monolith” / „not running: start it from the Monolith icon”), `openAria` („Otwórz: {{name}}” / „Open: {{name}}”).

- [ ] **Step 1: Napisz testy** (wzór: `tests/unit/features/home/OpenPrs.test.tsx`; mock `apiFetch` i `src/lib/openExternal`):
  - `renders nothing when list is empty`;
  - `renders nothing when request fails`;
  - `running app: click calls openExternal with url` (`running: true`, zielona kropka `data-running="true"`);
  - `stopped app: button disabled, click does not call openExternal, title shows hint` (`data-running="false"`);
  - `refreshes status on interval while tab visible` (fake timery, `fireEvent` zamiast userEvent: zob. pamięć „Pułapki TS i Vitest”).
  - wariant EN w tym samym pliku: etykieta „My apps”.
- [ ] **Step 2:** `npx vitest run tests/unit/features/home/AppsRow.test.tsx`. Oczekiwane: FAIL.
- [ ] **Step 3: Zaimplementuj `AppsRow`.** Własny `useEffect`: wczytanie przy starcie, odświeżanie co 60 s przy widocznej karcie i po powrocie na kartę (wzór: `OpenPrs.tsx`, stała `APPS_REFRESH_MS`). Błąd = stan „brak”, bez komunikatu. Przycisk na aplikację: ikona, nazwa, kropka; `disabled` i `title={t("home:apps.down")}` gdy `!running`.
- [ ] **Step 4: Dodaj klucze PL i EN** w `home.ts` (sekcja `apps`) oraz style `.kok-apps*` w `home.css` (wąski rząd, kropka zielona/szara jak `kok-statusbar__vault`).
- [ ] **Step 5:** `npx vitest run tests/unit/features/home tests/unit/i18n`. Oczekiwane: PASS (parytet kluczy, istniejące testy `HomeView` bez zmian lub z dołożonym mockiem `/api/apps`).
- [ ] **Step 6: Commit** `feat(home): rząd „Moje aplikacje” na Kokpicie`.

## Task 4: Start Design OS razem z Monolith

**Files:**

- Modify: `scripts/prod/lib.sh` (nowe funkcje), `scripts/prod/start-prod.sh`, `scripts/prod/CLAUDE.md`
- Test: `tests/unit/scripts/prod/lib.test.ts` (wzór istniejących testów w tym pliku)

**Interfaces:**

- Produces w `lib.sh`:
  - `prod_tcp_listening PORT` → kod 0, gdy `127.0.0.1:PORT` odpowiada (`(exec 3<>/dev/tcp/127.0.0.1/$PORT) 2>/dev/null`), inaczej 1;
  - `prod_design_os_ready DIR` → kod 0, gdy `DIR/node_modules/.bin/next` jest wykonywalny i istnieje `DIR/.next/BUILD_ID`.
- Zmiana w `start-prod.sh`: zmienne `DESIGN_OS_DIR="${DESIGN_OS_DIR:-$HOME/projects/Brain_7224/DesignOS}"`, `DESIGN_OS_PORT=3102`, `DESIGN_OS_PID=""`; jedna funkcja `cleanup` w pułapce `EXIT` zabija `SERVER_PID` i `DESIGN_OS_PID` (zastępuje obecny `trap ... kill "$SERVER_PID"`).

- [ ] **Step 1: Napisz testy `lib.sh`** (bash przez `execFileSync`, jak w istniejącym `lib.test.ts`): `prod_tcp_listening` → 0 dla serwera na losowym porcie i 1 dla zamkniętego; `prod_design_os_ready` → 1 dla pustego katalogu i 0 dla katalogu z atrapą `node_modules/.bin/next` (`chmod +x`) i `.next/BUILD_ID`.
- [ ] **Step 2:** `npx vitest run tests/unit/scripts/prod/lib.test.ts`. Oczekiwane: FAIL.
- [ ] **Step 3: Dodaj obie funkcje do `lib.sh`.**
- [ ] **Step 4: Dodaj blok w `start-prod.sh`** po bloku `if [[ "$state" == "free" ]]` (po prewarmie), przed `exec 9>&-`, wykonywany także gdy `state=monolith` i tylko poza `MONOLITH_BUILD_ONLY=1`:
  - katalog nie istnieje lub `! prod_design_os_ready` → `log "OSTRZEŻENIE: Design OS pominięty (brak katalogu lub builda)"`;
  - `prod_tcp_listening 3102` → log „Design OS już działa” i bez startu (nie startuje drugiej kopii);
  - inaczej `(cd "$DESIGN_OS_DIR" && exec ./node_modules/.bin/next start -p 3102 -H 127.0.0.1 9>&-) &`, `DESIGN_OS_PID=$!`, wynik w logu; błąd startu nie wywołuje `die`.
  - W trybie `MONOLITH_NO_WINDOW=1` obecne `wait "$SERVER_PID"` zostaje; gdy `SERVER_PID` jest pusty (`state=monolith`), bez zmian.
- [ ] **Step 5: Sprawdź ręcznie na kopii** (bez ikony): `bash -n scripts/prod/start-prod.sh`, `shellcheck scripts/prod/start-prod.sh scripts/prod/lib.sh` jeśli jest. Pełny start sprawdza użytkownik z ikony (patrz Task 5 krok 4).
- [ ] **Step 6: Zaktualizuj `scripts/prod/CLAUDE.md`**: Design OS startuje z `~/projects/Brain_7224/DesignOS` (bez worktree), wymaga zbudowanego `.next` (`npm run build` w DesignOS po zmianach), zatrzymuje się razem z Monolith.
- [ ] **Step 7:** `npx vitest run tests/unit/scripts`. Oczekiwane: PASS. Commit `feat(prod): start Design OS razem z Monolith`.

## Task 5: Dokumentacja, makieta, wpis w vaulcie

**Files:**

- Modify: `docs/nexus-vault-formaty-yaml.md` (sekcja `Apps/apps.yaml`: pola, walidacja, przykład), `docs/mockups/karty/cards/01-kokpit.html` (rząd pod „N spotkań dziś”), `docs/superpowers/specs/2026-12-02-kokpit-moje-aplikacje-design.md` (status: wdrożone), `../NEXUS/Vault/Projects/monolith/index.md` (fakt: `bc_apps`, `Apps/apps.yaml`, port 3102 startuje ze skryptu prod)
- Create (w prawdziwym vaulcie, po zgodzie użytkownika): `../NEXUS/Vault/Apps/apps.yaml`

- [ ] **Step 1:** Opisz format w `docs/nexus-vault-formaty-yaml.md`, zaktualizuj makietę i kartę projektu (NEXUS: commit + push od razu, wg zasady).
- [ ] **Step 2:** Zapytaj użytkownika o zgodę na zapis `Vault/Apps/apps.yaml` z jednym wpisem (`id: design-os`, `name: Design OS`, `url: http://127.0.0.1:3102`, `port: 3102`, `icon: 🎨`, `created: 2026-12-02`). Bez zgody pomiń.
- [ ] **Step 3: Weryfikacja zbiorcza** (przez `cursor`, skill `/verify`): `npx tsc --noEmit`, `npx vitest run`, `npm run lint`. Oczekiwane: kody 0.
- [ ] **Step 4: Sprawdzenie wyglądu na dev 3100 (tylko odczyt)**: Kokpit pokazuje rząd z zieloną kropką, gdy Design OS działa na 3102, i szarą, gdy go zatrzymać; klik w zieloną ikonę otwiera Chrome. Start z ikony pulpitu sprawdza użytkownik (po merge'u do `main`, `setup-prod.sh` wg `scripts/prod/CLAUDE.md`).
- [ ] **Step 5:** Review diffa przez `agy --role review`, poprawki, PR do `main` (opis: co zmienione, wynik testów, checklista BEZP niepotrzebna: bez LLM).

---

## Self-review

- Pokrycie spec: lista w vaulcie, kropka, pasek, otwieranie, start w skrypcie, i18n, makieta, dokumenty: Tasks 1–5.
- Typy: `AppEntry` → `listApps` (`+ running`) → `AppDTO`; `isPortListening` nazwane tak samo w Taskach 1 i 2; `AppsRow` używa `AppsResponseDTO`.
- Otwarte dla wykonawcy (zostawione w spec): wygląd ikony i kropki, dokładne nazwy klas CSS.
- Moje decyzje w planie do potwierdzenia: Design OS bez builda jest pomijany (nie buduję go przy starcie, żeby start Monolith się nie wydłużał); odświeżanie statusu co 60 s.
