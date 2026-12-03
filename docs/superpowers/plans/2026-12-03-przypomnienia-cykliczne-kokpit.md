# Przypomnienia cykliczne (Kokpit + kalendarz) — plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Żółty pasek na górze Kokpitu dla zaległych przypomnień cyklicznych z przyciskiem „Zrobione” oraz żółty wpis tylko do odczytu w kalendarzu w dniu terminu.

**Architecture:** Nowy kontekst `contexts/bc_reminders` (wzór: `bc_apps`) czyta i zapisuje `Vault/Reminders/reminders.yaml` przez `lib/nexus/yaml-store`. Kokpit pobiera `GET /api/reminders` w nowym komponencie `RemindersBar`. `bc_calendar/services` dokleja przypomnienia jak dziś `task_deadline` (nigdy nie zapisywane).

**Tech Stack:** Next.js 16, React 19, TypeScript 6, zod 4, Vitest 5, i18next.

**Spec:** `docs/superpowers/specs/2026-12-03-przypomnienia-cykliczne-kokpit-design.md`

## Global Constraints

- Plik danych: `Reminders/reminders.yaml` (względem vaulta), klucz listy `reminders`; pola `id`, `name`, `every`, `next`, opcjonalne `hint`.
- `every`: `^\d+[dwm]$` (n ≥ 1); `next`: `RRRR-MM-DD`. Wpis z błędem pomijany.
- „Zrobione”: nowe `next` = dziś (data lokalna serwera, `formatYmd(new Date())` z `lib/dateRef.ts`) + `every`; zmienia tylko pole `next`.
- Dodanie miesięcy przycina dzień do końca miesiąca: `2027-01-31` + `1m` = `2027-02-28`.
- Testy zapisu tylko na `setupTempVault()` (`tests/unit/helpers/tempVault.ts`), porównanie treści pliku z literałem.
- Teksty UI przez i18n, PL i EN (test parytetu kluczy).
- Zmiany w `tests/unit/architecture.static.test.ts` nie są potrzebne; jeśli test pęknie, naprawia się kod.
- Ikona: SVG ze specu §5, 18 px, `stroke="currentColor"`.

## Review Focus

- Brak pliku `reminders.yaml` → pusta lista, Kokpit i kalendarz działają bez błędu (test w Task 1 i Task 3).
- Plik, który się nie parsuje → `GET /api/reminders` zwraca błąd, a Kokpit nie pada (pasek po prostu się nie pokazuje; test w Task 2). Kalendarz bez przypomnień, ale z resztą wpisów (test w Task 3).
- „Zrobione” dla nieznanego `id` → 404, plik bez zmian (test w Task 1).
- Wpis z `next` dalej niż zakres kalendarza → nie pojawia się w tym miesiącu (test w Task 3).
- Podwójny klik „Zrobione” → drugi zapis liczy od dziś, wynik ten sam (przycisk wyłączony w trakcie żądania; test w Task 2).

---

### Task 1: Kontekst `bc_reminders` i trasy API

**Files:**

- Create: `contexts/bc_reminders/{models,repositories,services,schemas,router}.ts`
- Create: `app/api/reminders/route.ts`, `app/api/reminders/[id]/done/route.ts`
- Test: `tests/unit/contexts/bc_reminders/{services,repositories,router}.test.ts`
- Modify: `docs/nexus-vault-formaty-yaml.md` (nowa sekcja „Przypomnienia”: format z Global Constraints i zdanie „agent dodaje wpis na prośbę »dodaj«”)

**Interfaces:**

- Produces (`models.ts`): `type ReminderEvery = { n: number; unit: "d" | "w" | "m" }`; `type Reminder = { id: string; name: string; every: ReminderEvery; next: string; hint?: string }`.
- Produces (`services.ts`): `listReminders(): Promise<Reminder[]>` (wszystkie poprawne); `dueReminders(today: string): Promise<(Reminder & { daysOverdue: number })[]>` (`next <= today`, sort po `next`); `markDone(id: string, today: string): Promise<Reminder>` (rzuca `NotFoundError` z `lib/errors.ts`); `addEvery(date: string, every: ReminderEvery): string`.
- Produces (`repositories.ts`): `readReminders(): Reminder[]`; `setNext(id: string, next: string): Promise<boolean>` (false = brak `id`).
- Produces (`schemas.ts`): `ReminderDto = { id; name; hint?: string; next; daysOverdue: number }`, `toReminderDTO`, `toRemindersResponseDTO(list) => { reminders: ReminderDto[] }`, `reminderIdSchema` (zod, niepusty string).
- Produces (`router.ts`): `getReminders()` → `{ reminders }` z zaległymi na dziś; `postReminderDone(_req, ctx: { params: Promise<{ id: string }> })` → `ReminderDto` z nowym `next`, `daysOverdue: 0`.

- [ ] **Step 1: Testy `services.test.ts`**
  - `addEvery("2026-12-03", {n:1,unit:"m"})` → `"2027-01-03"`; `("2027-01-31", 1m)` → `"2027-02-28"`; `("2028-01-31", 1m)` → `"2028-02-29"`; `("2026-12-30", 1w)` → `"2027-01-06"`; `("2026-12-31", 2d)` → `"2027-01-02"`.
  - `dueReminders("2027-01-06")` przy `next` `2027-01-03` i `2027-02-01` → jeden wpis, `daysOverdue: 3`; przy `next === today` → `daysOverdue: 0`.
- [ ] **Step 2: Testy `repositories.test.ts`** (tymczasowy vault)
  - Brak pliku → `readReminders()` = `[]`.
  - Wpisy bez `name`, z `every: "1x"`, z `next: "3.01.2027"` pominięte, poprawny zostaje.
  - `setNext("audyt-workspace", "2027-02-05")` na pliku z dwoma wpisami: treść pliku równa literałowi, w którym zmieniło się tylko `next` pierwszego wpisu (literał ustal po formacie `formatYamlList`).
  - `setNext("brak", …)` → `false`, plik bez zmian.
- [ ] **Step 3: Testy `router.test.ts`** (fałszywy czas `vi.setSystemTime(new Date(2027, 0, 6, 12))`)
  - `GET` → `{ reminders: [{ id: "audyt-workspace", name: "Audyt workspace", hint: "/audyt-workspace", next: "2027-01-03", daysOverdue: 3 }] }`.
  - `POST done` → 200, `next: "2027-02-06"`; plik ma `next: 2027-02-06`.
  - `POST done` dla `brak` → 404.
- [ ] **Step 4: Uruchom, oczekuj FAIL** — `npx vitest run tests/unit/contexts/bc_reminders`
- [ ] **Step 5: Implementacja** pięciu plików według Interfaces (wzór `bc_apps`: `readList`/`updateList`, `str`/`optStr`). Trasy to tylko re-eksport; `app/api/reminders/route.ts` ma `export const dynamic = "force-dynamic"` (wymaga `api-routes-dynamic.static.test.ts`). `addEvery` liczy na `Date.UTC`, bez bibliotek.
- [ ] **Step 6: Uruchom, oczekuj PASS** — ten sam `vitest` oraz `npx vitest run tests/unit/architecture.static.test.ts tests/unit/api-routes-dynamic.static.test.ts`
- [ ] **Step 7: Commit** — `feat(reminders): kontekst bc_reminders i trasy API`

### Task 2: Pasek w Kokpicie

**Files:**

- Create: `src/features/home/RemindersBar.tsx`
- Modify: `src/features/home/HomeView.tsx` (pasek nad `<header className="kok-head">`, czyli na samej górze, nad tytułem i `AppsRow`), `src/features/home/home.css` (styl `.kok-reminder`: żółta ramka i tło jak w makiecie A), pliki i18n `home` PL i EN
- Test: `tests/unit/features/home/RemindersBar.test.tsx`

**Interfaces:**

- Consumes: `GET /api/reminders`, `POST /api/reminders/{id}/done`, typ `ReminderDto` z `contexts/bc_reminders/schemas`.
- Produces: `RemindersBar({ apiFetch }: { apiFetch: (url: string, options?: RequestInit) => Promise<Response> })`.

Klucze i18n (PL / EN): `home:reminders.dueToday` „termin dziś” / “due today”; `home:reminders.overdue` „termin minął {{count}} dni temu” / “overdue by {{count}} days” (z formami liczby mnogiej i18next); `home:reminders.done` „Zrobione” / “Done”; `home:reminders.error` „Nie udało się zapisać” / “Could not save”.

- [ ] **Step 1: Testy** (wzór mocków: `AppsRow.test.tsx`)
  - Pusta lista → komponent nic nie renderuje.
  - Dwa zaległe → dwa paski w kolejności z API; widać nazwę, `hint` w `<code>`, „termin minął 3 dni temu”, a dla `daysOverdue: 0` „termin dziś”.
  - Klik „Zrobione” → `POST /api/reminders/audyt-workspace/done` z metodą `POST`; pasek znika; przycisk `disabled` do końca żądania.
  - POST z błędem → pasek zostaje, widać „Nie udało się zapisać”.
  - GET z błędem → nic nie renderuje, bez wyjątku.
- [ ] **Step 2: FAIL** — `npx vitest run tests/unit/features/home/RemindersBar.test.tsx`
- [ ] **Step 3: Implementacja** `RemindersBar` (ikona SVG ze specu §5 inline, `aria-hidden`), wpięcie w `HomeView`, CSS, i18n.
- [ ] **Step 4: PASS** — ten sam test i `npx vitest run tests/unit/i18n`
- [ ] **Step 5: Commit** — `feat(home): pasek przypomnień w Kokpicie`

### Task 3: Przypomnienia w kalendarzu

**Files:**

- Modify: `contexts/bc_calendar/models.ts` (`CalendarEntry.type`: dodaj `"reminder"`), `contexts/bc_calendar/schemas.ts:51` (to samo), `contexts/bc_calendar/services.ts` (`getCalendarEvents`)
- Modify: `src/features/calendar/calendarEventStyle.ts`, `CalendarMonthGrid.tsx`, `CalendarView.tsx`, `calendar.css`
- Test: `tests/unit/contexts/bc_calendar/services.test.ts`, test widoku kalendarza obok istniejących testów `task_deadline` w `tests/unit/features/calendar/`

**Interfaces:**

- Consumes: `listReminders()` z `contexts/bc_reminders/services`.
- Produces: wpis `{ id: "reminder:<id>", date: next, start_minutes: TASK_DEADLINE_START_MINUTES, duration_minutes: TASK_DEADLINE_DURATION_MINUTES, title: name, tags: [], color: "#eab308", type: "reminder" }`.

- [ ] **Step 1: Testy services** (tymczasowy vault z `Reminders/reminders.yaml`)
  - Zakres `2027-01-01..2027-01-31`, `next: 2027-01-03` → jest wpis `reminder:audyt-workspace` w dniu `2027-01-03`.
  - `next: 2027-02-03` → brak wpisu w styczniu.
  - Brak pliku → wynik jak dziś (tylko wydarzenia i `task_deadline`).
  - Plik, który się nie parsuje → wydarzenia i `task_deadline` nadal zwrócone, bez przypomnień.
  - Po `getCalendarEvents` pliki `Calendar/*.yaml` bez zmian.
- [ ] **Step 2: Testy UI** — wpis `reminder` ma klasę `kal-ev--reminder` / `pill--reminder`, klik nie otwiera formularza edycji, nie liczy się do statystyk tygodnia (wzór: obsługa `task_deadline` w `CalendarView.tsx:153-250`).
- [ ] **Step 3: FAIL** — `npx vitest run tests/unit/contexts/bc_calendar tests/unit/features/calendar`
- [ ] **Step 4: Implementacja.** W `services.ts` filtr zakresu jak `taskDueDateInRange`; błąd odczytu przypomnień łapany i pomijany. W UI warunki `=== "task_deadline"` rozszerzone o `"reminder"` tam, gdzie chodzi o „nie edytuj / nie licz”; własny żółty styl.
- [ ] **Step 5: PASS** — ten sam `vitest`, potem pełne sprawdzenia przez `/verify` (tsc + vitest + lint)
- [ ] **Step 6: Commit** — `feat(calendar): przypomnienia jako żółte wpisy tylko do odczytu`

### Task 4: Dane i Design OS (po merge'u, poza repo Monolith)

- [ ] **Step 1:** Utwórz `NEXUS/Vault/Reminders/reminders.yaml` z wpisem: `id: audyt-workspace`, `name: Audyt workspace`, `every: 1m`, `next: 2027-01-03`, `hint: /audyt-workspace`. Commit i push w NEXUS.
- [ ] **Step 2:** Sprawdź na dev 3100 (tylko odczyt): Kokpit bez paska (termin w przyszłości), kalendarz w styczniu ma żółty wpis 3 stycznia. Pasek sprawdź na tymczasowym vaulcie z `next` w przeszłości i zrób zrzut.
- [ ] **Step 3:** Wpis w Design OS: `NEXUS/Vault/Design/entries/<id>.md` (kategoria `icons`, tytuł „Kokpit · pasek przypomnienia”, `source: repo:monolith:src/features/home/RemindersBar.tsx`, w treści kod SVG ikony), obraz w `Vault/Design/assets/<id>.png`. Najprościej przez formularz Design OS (3102) z wklejeniem zrzutu. Commit i push w NEXUS.
