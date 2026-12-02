# Zakładki aplikacji w oknie Monolith (etap 1) — plan wdrożenia

> **Dla wykonawcy:** wymagany skill: subagent-driven-development (zalecany) albo executing-plans. Kroki mają checkboxy (`- [ ]`). Przed kodem przejdź skill `minimalny-kod` i `test-driven-development`.

**Cel:** klik aplikacji w „Moje aplikacje” otwiera ją jako zakładkę w tym samym oknie Monolith (ramka `iframe`), z paskiem zakładek nad treścią.

**Architektura:** stan zakładek to czysty reducer (`src/features/app-tabs/`), trzymany w `src/App.tsx` przez hook. Backend `bc_apps` dostaje tylko opcjonalne pole `start` (tekst do wyświetlenia). Zakładka trzyma migawkę `AppDTO` pobraną przez `AppsRow`, więc nie ma drugiego pobierania listy. Pasek jest widoczny tylko, gdy otwarto co najmniej jedną aplikację; bez zakładek Monolith wygląda jak dziś.

**Stack:** Next 16 + React 19 + TS, Tailwind/CSS projektu, Vitest + Testing Library, Playwright, i18next (PL/EN).

**Spec:** `docs/superpowers/specs/2026-12-02-zakladki-aplikacji-design.md`

## Ograniczenia globalne

- UI (`src/**`) importuje z kontekstu tylko `@/contexts/bc_apps/schemas`.
- Ramka tylko z `url` z `GET /api/apps` (walidowany w `bc_apps`: `http(s)` na `127.0.0.1`/`localhost`); żadnego pola adresu wpisywanego w UI.
- Ramka: `allow="clipboard-write"` i `sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-popups"` (bez `allow-top-navigation`).
- Zakładki tylko w pamięci, bez zapisu (localStorage, vault): start zawsze od Kokpitu. Jedna zakładka na aplikację (`id`).
- Monolith niczego nie uruchamia; pole `start` tylko się wyświetla.
- Teksty w i18n PL i EN (test parytetu kluczy). Kod projektów tylko do odczytu; zapisy ręczne tylko w `NEXUS/Vault/Apps/apps.yaml`.
- Testów architektury (`tests/unit/architecture.static.test.ts`) nie zmieniamy; jeśli pęknie, naprawiamy kod.
- Istniejące asercje wolno zmienić tylko tam, gdzie zmienia się zachowanie z specu (przycisk nieaktywnej aplikacji jest klikalny; zmieniony tekst podpowiedzi), i tylko tak, żeby dalej coś sprawdzały.
- Gałąź robocza: `feat/zakladki-aplikacji` (worktree wg skilla `using-git-worktrees`); commity po polsku, z końcówką `Co-Authored-By` z instrukcji sesji.

## Przegląd ryzyk (Review Focus)

1. Otwarcie tej samej aplikacji drugi raz → nadal jedna zakładka, aktywna, z odświeżoną migawką (Task 2).
2. Zamknięcie aktywnej zakładki w środku listy → przechodzi na poprzednią, a gdy jej nie ma, na Monolith (Task 2).
3. `Alt+cyfra`, klik w `CardRail` i paleta komend przy aktywnej zakładce aplikacji → wracają do Monolith i wybierają kartę (Task 4).
4. Aplikacja bez `start` i z `running: false` → komunikat bez komendy, bez pustej ramki (Task 3).
5. Aplikacja zniknie z `apps.yaml` albo przestanie działać po otwarciu zakładki → otwarta zakładka zostaje (migawka), bez wyjątku (Task 2/3).

---

### Task 1: Pole `start` w `bc_apps`

**Pliki:**

- Modify: `contexts/bc_apps/models.ts`, `contexts/bc_apps/repositories.ts`, `contexts/bc_apps/schemas.ts`
- Modify: `docs/nexus-vault-formaty-yaml.md` (sekcja „Moje aplikacje: `Apps/apps.yaml`”)
- Test: `tests/unit/contexts/bc_apps/repositories.test.ts`, `tests/unit/contexts/bc_apps/router.test.ts`

**Interfejsy:**

- Produkuje: `AppEntry.start?: string`; `AppDTO.start?: string` (`type AppDTO = { id; name; url; icon; running; start?: string }`).

- [ ] **Krok 0: commit dokumentów** — dodaj spec i ten plan do gałęzi: `git add docs/superpowers/specs/2026-12-02-zakladki-aplikacji-design.md docs/superpowers/plans/2026-12-02-zakladki-aplikacji.md` i commit `docs(apps): spec i plan zakładek aplikacji`.
- [ ] **Krok 1: testy (czerwone).**
      W `repositories.test.ts`: `reads optional start` (wpis z `start: "bash start.sh"` → `apps[0].start === "bash start.sh"`) oraz `start is undefined when missing or blank` (brak pola i `start: "  "` → `undefined`). W `router.test.ts`: odpowiedź zawiera `start`, gdy serwis go zwraca, i nie ma klucza `start`, gdy go brak (`toEqual` bez klucza).
- [ ] **Krok 2: uruchom** `npx vitest run tests/unit/contexts/bc_apps` — oczekiwane: FAIL.
- [ ] **Krok 3: implementacja.** `models.ts`: `start?: string` w `AppEntry`. `repositories.ts` `toEntry`: `start: optStr(record.start)`. `schemas.ts`: `start?: string` w `AppDTO`, `toAppDTO` kopiuje `start` tylko gdy zdefiniowany (bez klucza z `undefined`, żeby JSON był czysty). Router bez zmian.
- [ ] **Krok 4: dokumentacja formatu.** W `docs/nexus-vault-formaty-yaml.md` dopisz do przykładu i listy pól: `start` opcjonalny, tekst (komenda startu) tylko do wyświetlenia w zakładce nieuruchomionej aplikacji; Monolith go nie wykonuje.
- [ ] **Krok 5: uruchom** `npx vitest run tests/unit/contexts/bc_apps` — oczekiwane: PASS.
- [ ] **Krok 6: commit** `feat(apps): opcjonalne pole start we wpisie aplikacji`.

---

### Task 2: Stan zakładek (reducer i hook)

**Pliki:**

- Create: `src/features/app-tabs/tabsState.ts`, `src/features/app-tabs/useAppTabs.ts`
- Test: `tests/unit/features/app-tabs/tabsState.test.ts`

**Interfejsy:**

- Consumes: `AppDTO` z `@/contexts/bc_apps/schemas`.
- Produkuje:
  - `export const MONOLITH_TAB = "monolith"`
  - `export type TabsState = { open: AppDTO[]; active: string }` (`active` to `MONOLITH_TAB` albo `id` aplikacji)
  - `export type TabsAction = { type: "open"; app: AppDTO } | { type: "close"; id: string } | { type: "activate"; id: string } | { type: "showMonolith" }`
  - `export const initialTabs: TabsState` (`open: []`, `active: MONOLITH_TAB`)
  - `export function tabsReducer(state: TabsState, action: TabsAction): TabsState`
  - `export function useAppTabs(): { tabs: TabsState; openApp(app: AppDTO): void; closeTab(id: string): void; activate(id: string): void; showMonolith(): void }` (funkcje stabilne przez `useCallback`).

- [ ] **Krok 1: testy `tabsReducer` (czerwone)**, każdy jako osobny `it`:
  - `open` nowej aplikacji dodaje na koniec i aktywuje;
  - `open` aplikacji o tym samym `id` nie dubluje, aktywuje i podmienia migawkę (np. `running: false` → `true`), kolejność bez zmian;
  - `close` nieaktywnej zostawia `active`;
  - `close` aktywnej ze środka listy `[a,b,c]`, aktywne `b` → `active === "a"`;
  - `close` aktywnej pierwszej z `[a,b]` → `active === MONOLITH_TAB` (spec: poprzednia lub Monolith), `open === [b]`;
  - `close` ostatniej zakładki → `open === []`, `active === MONOLITH_TAB`;
  - `close` nieznanego `id` zwraca ten sam stan;
  - `activate` nieznanego `id` zwraca ten sam stan; `activate` znanego ustawia `active`;
  - `showMonolith` ustawia `active === MONOLITH_TAB` i nie rusza `open`.
- [ ] **Krok 2: uruchom** `npx vitest run tests/unit/features/app-tabs/tabsState.test.ts` — FAIL.
- [ ] **Krok 3: implementacja** `tabsReducer` (czysta funkcja, bez mutacji) i `useAppTabs` (`useReducer` + `useCallback`).
- [ ] **Krok 4: uruchom** ten sam test — PASS.
- [ ] **Krok 5: commit** `feat(app-tabs): reducer stanu zakładek aplikacji`.

---

### Task 3: Pasek zakładek i ramka aplikacji

**Pliki:**

- Create: `src/features/app-tabs/AppTabsBar.tsx`, `src/features/app-tabs/AppFrame.tsx`, `src/features/app-tabs/app-tabs.css` (importowany tak, jak `home.css` w `HomeView`)
- Modify: `src/i18n/locales/pl/shell.ts`, `src/i18n/locales/en/shell.ts` (nowy obiekt `appTabs`), `src/i18n/locales/pl/home.ts`, `src/i18n/locales/en/home.ts` (tekst `apps.down`)
- Test: `tests/unit/features/app-tabs/AppTabsBar.test.tsx`, `tests/unit/features/app-tabs/AppFrame.test.tsx`

**Interfejsy:**

- Consumes: `AppDTO`, `MONOLITH_TAB`.
- Produkuje:
  - `AppTabsBar(props: { open: AppDTO[]; active: string; onActivate(id: string): void; onClose(id: string): void; onShowMonolith(): void }): JSX.Element | null` — `null`, gdy `open` jest puste. Kontener `role="tablist"` z `aria-label` z `appTabs.tablistAria`; zakładka „Monolith” i po jednej na aplikację (`role="tab"`, `aria-selected`), przycisk zamknięcia z `aria-label` `appTabs.close` (`{{name}}`); zamknięcie nie aktywuje zakładki (`stopPropagation`).
  - `AppFrame(props: { app: AppDTO; visible: boolean }): JSX.Element` — gdy `app.running`: `<iframe title={app.name} src={app.url} allow="clipboard-write" sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-popups">`; gdy nie: komunikat `appTabs.down` (`{{name}}`) i, gdy jest `app.start`, tekst `appTabs.startHint` plus `<code>{app.start}</code>`, a bez `start` tekst `appTabs.noStart`. `visible: false` ukrywa kontener (`hidden`), ale nie odmontowuje ramki.
- Klucze i18n (PL → EN): `appTabs.monolith` „Monolith” → „Monolith”; `appTabs.tablistAria` „Otwarte aplikacje” → „Open apps”; `appTabs.close` „Zamknij: {{name}}” → „Close: {{name}}”; `appTabs.down` „{{name}} nie działa” → „{{name}} is not running”; `appTabs.startHint` „Uruchom w terminalu:” → „Run in a terminal:”; `appTabs.noStart` „Uruchom aplikację ręcznie.” → „Start the app manually.”. Zmiana `home.apps.down`: PL „nie działa: kliknij, by zobaczyć, jak uruchomić”, EN „not running: click to see how to start it”.

- [ ] **Krok 1: testy `AppTabsBar` (czerwone):** nic nie renderuje przy pustej liście; renderuje zakładkę Monolith i po jednej na aplikację; aktywna ma `aria-selected="true"`; klik zakładki woła `onActivate(id)`, klik „Monolith” woła `onShowMonolith`; klik przycisku zamknięcia woła `onClose(id)` i nie woła `onActivate`.
- [ ] **Krok 2: testy `AppFrame` (czerwone):** `running: true` → `iframe` z `src === url`, `title === name`, `allow` zawiera `clipboard-write`, `sandbox` zawiera `allow-scripts` i **nie** zawiera `allow-top-navigation`; `running: false` + `start` → brak `iframe`, widać nazwę, `bash start.sh` w `<code>`; `running: false` bez `start` → brak `iframe`, widać `appTabs.noStart`; `visible: false` → kontener ukryty, a `iframe` nadal w DOM.
- [ ] **Krok 3: uruchom** oba pliki testów — FAIL.
- [ ] **Krok 4: implementacja** komponentów, CSS (spójny z `cards.css`/`home.css`, zmienne `--s-*`, `--bg`, `--text`) i kluczy i18n w obu językach.
- [ ] **Krok 5: uruchom** `npx vitest run tests/unit/features/app-tabs tests/unit/i18n` — PASS (w tym parytet kluczy).
- [ ] **Krok 6: commit** `feat(app-tabs): pasek zakładek i ramka aplikacji`.

---

### Task 4: Podpięcie w Kokpicie i w shellu

**Pliki:**

- Modify: `src/features/home/AppsRow.tsx`, `src/features/home/HomeView.tsx`, `src/App.tsx`
- Test: `tests/unit/features/home/AppsRow.test.tsx` (zmiana zachowania), `tests/unit/features/app-tabs/AppShellTabs.test.tsx` (nowy, jeśli logika wejdzie do osobnego komponentu; w przeciwnym razie test `selectCard` w teście komponentu `App`, jeśli taki istnieje)

**Interfejsy:**

- Consumes: `useAppTabs`, `AppTabsBar`, `AppFrame`, `MONOLITH_TAB`.
- Produkuje: `AppsRow(props: { apiFetch: ApiFetch; onOpenApp(app: AppDTO): void })`; `HomeView` dostaje prop `onOpenApp(app: AppDTO): void` i przekazuje go do `AppsRow`.

- [ ] **Krok 1: testy `AppsRow` (czerwone).** Zmień dwa istniejące testy zgodnie ze specem: (a) działająca aplikacja: klik woła `onOpenApp(APP)` i **nie** woła `openExternal` (usuń mock `openExternal` z pliku); (b) zatrzymana: przycisk **nie** jest `disabled`, klik woła `onOpenApp({ ...APP, running: false })`, `title` to `„nie działa: kliknij, by zobaczyć, jak uruchomić”`. Pozostałe testy (lista pusta, błąd, odświeżanie) przekazują `onOpenApp={vi.fn()}`.
- [ ] **Krok 2: test shellu (czerwony).** Cel: przy aktywnej zakładce aplikacji `selectCard` (z `CardRail`, `Alt+cyfra`, palety) wraca do Monolith, a treść Monolith pozostaje zamontowana (ukryta, nie odmontowana: np. stan `HomeView` nie ginie). Jeśli `App.tsx` nie da się sensownie testować w całości, wyciągnij układ do małego komponentu `AppShellTabs` w `src/features/app-tabs/` (props: `tabs`, `children`, akcje) i testuj go: z `active === id` dzieci są ukryte (`hidden`) i `AppFrame` widoczny; z `active === MONOLITH_TAB` odwrotnie; nieaktywne ramki pozostają w DOM.
- [ ] **Krok 3: uruchom** `npx vitest run tests/unit/features/home/AppsRow.test.tsx tests/unit/features/app-tabs` — FAIL.
- [ ] **Krok 4: implementacja `AppsRow`/`HomeView`:** `onClick={() => onOpenApp(app)}`; usuń `disabled` i import `openExternal`; `data-running` zostaje (stylowanie kropki i przygaszenie przez CSS bez blokowania kliku).
- [ ] **Krok 5: implementacja w `App.tsx`:** `const appTabs = useAppTabs();` oraz `const selectCardInMonolith = useCallback((c) => { appTabs.showMonolith(); selectCard(c); }, …)` używane w `CardRail onSelect`, `buildCardCommands`, `useCardHotkeys onSelectCard`, `captureInbox` i `openProject`. Układ: po `CardRail` kolumna `<div className="flex-1 min-w-0 min-h-0 flex flex-col">` z `AppTabsBar`, panelem Monolith (dotychczasowy warunek `HomeView` albo `<div …>` widoków, opakowany `div` z klasą `hidden`, gdy `active !== MONOLITH_TAB`, inaczej `flex flex-1 min-w-0 min-h-0`) i po jednym `AppFrame` na `appTabs.tabs.open` (`visible = active === app.id`). `HomeView` dostaje `onOpenApp={appTabs.openApp}`. `MobileNav` i szuflada zostają jak są.
- [ ] **Krok 6: uruchom** `npx vitest run tests/unit/features tests/unit/desktop-shell.static.test.ts tests/unit/architecture.static.test.ts` — PASS (`HomeView` nadal importowany statycznie).
- [ ] **Krok 7: commit** `feat(app-tabs): otwieranie aplikacji w zakładce z Kokpitu`.

---

### Task 5: Wpisy aplikacji, sprawdzenie w przeglądarce, makieta

**Pliki:**

- Modify: `../NEXUS/Vault/Apps/apps.yaml` (ręcznie; zapisy aplikacji idą tylko do Vault)
- Modify: `docs/mockups/karty/cards/01-kokpit.html` (pasek zakładek na makiecie)
- Modify: `../NEXUS/Vault/Projects/monolith/index.md` (§ O projekcie: jedno zdanie o zakładkach)
- Test (opcjonalnie): `tests/e2e/app-tabs.spec.ts`

- [ ] **Krok 1: sprawdź ramki na żywo (przed dopisaniem wpisów).** Uruchom `npm run dev` (3100) i trzy aplikacje: Design OS (`npm run dev` w jej repo, port 3102), Gen_Podsum_AI (`bash start.sh`, front 3000), Portfolio (`npm start`, port 8000). Dopisz tymczasowo (lokalnie, nie commituj) wpisy do `apps.yaml` i sprawdź w oknie Monolith, osobno dla każdej: ramka się ładuje; zapis działa (Design OS: dodanie wpisu, brak 403; Gen_Podsum_AI: żądania do `localhost:5001` i brak błędów CORS w konsoli; wybór pliku działa przy `sandbox`); kopiowanie do schowka działa; w CRA nie ma pętli przeładowań od WebSocket HMR. **Wynik zapisz w opisie PR.** Jeśli któraś aplikacja nie działa w ramce, nie obchodź tego zmianą w jej kodzie (kod projektów tylko do odczytu): nie dopisuj jej do `apps.yaml` i zgłoś użytkownikowi do decyzji.
- [ ] **Krok 2: wpisy w `NEXUS/Vault/Apps/apps.yaml`** dla działających aplikacji, w formacie istniejącego wpisu Design OS, z polem `start`: Design OS (`start: "npm run dev w ~/projects/Brain_7224/DesignOS"` lub komenda z jej `package.json`), Gen_Podsum_AI (`id: gen-podsum-ai`, `url: http://127.0.0.1:3000`, `port: 3000`, `start: "bash start.sh w ~/projects/Gen_Podsum_AI"`), Portfolio (`id: portfolio`, `url: http://127.0.0.1:8000`, `port: 8000`, `start: "npm start w ~/projects/Portfolio"`). Zmiany w NEXUS: commit i push od razu (reguła użytkownika).
- [ ] **Krok 3: E2E (jeśli da się czysto):** `tests/e2e/app-tabs.spec.ts` stawia w teście atrapę aplikacji (`http.createServer` na wolnym porcie 127.0.0.1 ze stroną z tekstem), zapisuje `Apps/apps.yaml` w tymczasowym vaulcie (miejsce i sposób: `tests/e2e/global-setup.ts`), otwiera `/dashboard`, klika aplikację w „Moje aplikacje”, widzi zakładkę i tekst z ramki (`frameLocator`), zamyka zakładkę i wraca na Kokpit. Jeśli seedowanie vaulta w e2e wymaga większej przebudowy, pomiń i opisz w PR.
- [ ] **Krok 4: makieta i karta projektu:** dodaj pasek zakładek do `01-kokpit.html` i zdanie w karcie `monolith/index.md` (NEXUS: commit i push).
- [ ] **Krok 5: pełna weryfikacja:** `/verify build` (tsc, vitest, lint, build) — „przeszło” tylko gdy każda pozycja ma `exit 0`; dla e2e `npm run test:e2e`.
- [ ] **Krok 6: ręczne oględziny na dev 3100 (tylko odczyt vaulta)** i commit kodu/makiety: `feat(app-tabs): wpisy aplikacji, makieta, e2e`. Otwórz PR (opis z listą z kroku 1 i z checklistą; bez checklisty BEZP, bo kod nie woła modelu).

---

## Samoocena planu

- **Pokrycie specu:** pasek i zakładki (Task 2–4), jedna zakładka na aplikację (T2), zamknięcie/powrót (T2), ramka z `allow`/`sandbox` (T3), komunikat „nie działa” z `start` (T1, T3), klikalny przycisk przy szarej kropce (T4), skróty `Alt+cyfra` (T4), wpisy w `apps.yaml` po sprawdzeniu ramki (T5), ryzyka spike’u (T5 krok 1), makieta i doc formatu (T1, T5), start „czysto” (brak zapisu: Ograniczenia).
- **Spójność nazw:** `MONOLITH_TAB`, `TabsState`, `useAppTabs`, `AppTabsBar`, `AppFrame`, `onOpenApp`, `appTabs.*` jednolite w T2–T4.
- **Poza zakresem (etap 2):** uruchamianie aplikacji, Czytnik, zakładki dla stron zewnętrznych.
