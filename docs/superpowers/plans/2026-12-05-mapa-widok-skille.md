# Mapa: widok „Skille” (użycie i tokeny) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Klik „Skille” w Mapie pokazuje widok z kołami i listą użycia skilli (liczone z logów Claude Code), zamiast bocznego panelu.

**Architecture:** Nowy czytnik logów `lib/claude-logs/` (tylko odczyt, jak `lib/git/`) daje surowe zdarzenia użycia; `bc_map` agreguje je i wystawia `GET /api/map/skills-usage`; UI w `src/features/map/orb/` rysuje widok na scenie Mapy (scena zostaje, z pauzą).

**Tech Stack:** Next 16, React 19, TypeScript 6, zod 4, d3-hierarchy (już w stosie, `layouts/pack2d.ts`), Vitest 5, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-mapa-widok-skille-design.md`

## Global Constraints

- Logi tylko do odczytu; ścieżka musi leżeć w `homedir()/.claude/projects`, bez symlinków (jak `lib/git/repo-path.ts`). Nic nie zapisujemy do Vaulta.
- Do DTO, odpowiedzi API i błędów nie trafia żadna treść rozmów, tylko nazwa skilla, liczby i tokeny.
- Tokeny = `input_tokens + cache_creation_input_tokens + output_tokens`; `cache_read_input_tokens` pomijamy; deduplikacja po `message.id`, użycia po `tool_use.id`, wspólna dla wszystkich plików.
- Okno: ostatnie 7×24 h albo 30×24 h; domyślnie 30 dni i „Używane”; dzielnik tygodni to `days / 7`.
- Testy nigdy nie czytają prawdziwego `~/.claude`; czytnik przyjmuje katalog bazowy jako parametr.
- Architektura ADR-021: `app/api/**/route.ts` tylko re-eksport; UI importuje z kontekstu tylko `schemas`; zmiana `tests/unit/architecture.static.test.ts` (jeśli będzie potrzebna) to osobny commit.
- Teksty UI w `src/i18n/locales/{pl,en}/map.ts` (test parytetu kluczy); polskie znaki i typografia dosłownie.
- Komendy: `npm run test:run`, `npx tsc --noEmit`, `npm run lint`, `npm run test:e2e`.

## Review Focus

- Pusty katalog logów albo brak `~/.claude/projects`: widok pokazuje komunikat, API zwraca 200 z samymi skillami Arsenału (`uses: 0`).
- Uszkodzona linia JSON albo plik nieczytelny w środku logu: reszta pliku i innych plików liczy się dalej.
- Skill spoza Arsenału (np. `agentic-sdlc:planning-from-spec`) i nazwa z wiodącym `/`: na liście, bez podglądu, nieklikalny.
- Wznowiona sesja kopiująca historię do drugiego pliku: użycie liczy się raz.
- „Wszystkie” z samymi zerami i `uses = 0`: brak dzielenia przez zero (`tokensPerRun = 0`).

---

### Task 1: Czytnik logów `lib/claude-logs/skill-usage.ts`

**Files:**

- Create: `lib/claude-logs/skill-usage.ts`
- Test: `tests/unit/lib/claude-logs/skill-usage.test.ts`

**Interfaces:**

- Produces:
  - `type SkillEvent = { id: string; skill: string; at: number; tokens: number; source: "tool" | "command" }` (`id` = `tool_use.id` albo `uuid` wpisu z `<command-name>`; `at` w ms).
  - `type SkillLogResult = { events: SkillEvent[]; warnings: number }`.
  - `normalizeSkillName(raw: string): string | null`: małe litery, ucięte wiodące `/`, tylko `[a-z0-9:._-]`, max 64 znaki, inaczej `null`.
  - `readSkillEvents(opts: { sinceMs: number; root?: string }): Promise<SkillLogResult>`: `root` domyślnie `path.join(os.homedir(), ".claude", "projects")`.

- [ ] **Step 1: Napisz testy (czerwone).** Pliki jsonl budujesz w `fs.mkdtempSync` (helper `writeLog(root, rel, lines)` w teście). Nazwy testów i asercje:
  - `normalizeSkillName`: `"/Segreguj-Inbox"` → `"segreguj-inbox"`, `"plugin:skill"` → bez zmian, `"zły skill"` → `null`, 65 znaków → `null`.
  - „liczy tool_use Skill z przedziału okna”: dwa wpisy, jeden starszy niż `sinceMs` → `events.length === 1`.
  - „pomija rekordy bez timestamp (api-request-blob)”.
  - „deduplikuje usage po message.id”: trzy linie `assistant` z tym samym `message.id` i tym samym `usage` → `tokens` liczone raz.
  - „nie liczy cache_read”: `tokens === input + cache_creation + output`.
  - „okno kończy się na następnym user (nie tool_result, bez isMeta, bez isCompactSummary, bez `<command-`)”: tokeny assistant po tym wpisie nie wchodzą do skilla; wpisy `tool_result`/`isMeta`/`isCompactSummary` okna nie kończą.
  - „okno kończy się na następnym Skill”: dwa skille w kolejnych turach nie liczą tych samych tokenów.
  - „kilka tool_use Skill w jednym rekordzie dzieli tokeny po równo”.
  - „liczy `<command-name>/nazwa</command-name>` jako source `command`”.
  - „czyta rekurencyjnie `<sesja>/subagents/agent-*.jsonl`”.
  - „deduplikuje użycie po tool_use.id między plikami” (dwa pliki z tą samą linią → jedno zdarzenie).
  - „pomija uszkodzoną linię JSON i liczy dalej”; „odrzuconą nazwę liczy w warnings”.
  - „ignoruje symlinki” (symlink do pliku poza `root` nie jest czytany) i „brak `root` → `{ events: [], warnings: 0 }`”.
  - „pomija plik starszy niż okno po mtime” (`fs.utimesSync` ustawia stary mtime).
- [ ] **Step 2: Uruchom** `npx vitest run tests/unit/lib/claude-logs` — oczekiwane: FAIL (brak modułu).
- [ ] **Step 3: Zaimplementuj** `readSkillEvents` i `normalizeSkillName` w `lib/claude-logs/skill-usage.ts`. Podejście: `fs.promises.readdir` rekurencyjnie (`withFileTypes`, pomiń symlinki), czytanie `readline` po liniach; przed `JSON.parse` tani test `includes('"Skill"') || includes('"usage"') || includes("command-name") || includes('"type":"user"')`; cache wyniku parsowania pliku w `Map` po `(ścieżka, mtimeMs, rozmiar)`, ale deduplikacja globalna (zbiory `message.id` i `tool_use.id`) liczona po scaleniu plików, nie w cache. Ścieżkę ogranicz do `root` przez `fs.realpath` (jak `lib/git/repo-path.ts`).
- [ ] **Step 4: Uruchom** testy z kroku 2 — oczekiwane: PASS. Potem `npx tsc --noEmit`.
- [ ] **Step 5: Commit** (`feat(lib): czytnik logów Claude Code do statystyk skilli`).

---

### Task 2: Agregacja w `bc_map` (models, schemas, services, repositories)

**Files:**

- Modify: `contexts/bc_map/models.ts`, `contexts/bc_map/schemas.ts`, `contexts/bc_map/repositories.ts`, `contexts/bc_map/services/index.ts` (re-eksport)
- Create: `contexts/bc_map/services/skillUsage.ts`
- Test: `tests/unit/contexts/bc_map/skill-usage.test.ts`, `tests/unit/contexts/bc_map/schemas.test.ts` (dopisz)

**Interfaces:**

- Consumes: `readSkillEvents`, `SkillEvent` z Task 1; `listArsenal()` z `@/contexts/bc_arsenal/services` (wpisy `kind === "skill"` z `slug`, `name`).
- Produces:
  - `models.ts`: `type SkillUsage = { name: string; slug: string | null; uses: number; tokens: number }` i `type SkillsUsage = { days: 7 | 30; items: SkillUsage[]; warnings: number }`.
  - `repositories.ts`: `loadSkillEvents(days: 7 | 30, now: number): Promise<SkillLogResult>` (woła `readSkillEvents({ sinceMs: now - days*86400000 })`).
  - `services/skillUsage.ts`: `getSkillsUsage(days: 7 | 30, opts?: { now?: number; refresh?: boolean }): Promise<SkillsUsage>`: grupuje zdarzenia po nazwie, dopasowuje do slugów Arsenału (po `slug`, potem po `name` małymi literami; dopasowanie wiąże `slug`, brak = `null`), dodaje skille Arsenału z `uses: 0`, sortuje malejąco po `uses`, potem alfabetycznie.
  - `schemas.ts`: `MapSkillsUsageQuerySchema = z.object({ days: z.enum(["7","30"]).default("30").transform(Number), refresh: z.enum(["1"]).optional() })`; `type SkillUsageDto = { name: string; slug: string | null; uses: number; tokens: number; tokensPerRun: number; tokensPerWeek: number }`; `type SkillsUsageDto = { days: 7 | 30; totalTokens: number; totalUses: number; warnings: number; items: SkillUsageDto[] }`; `toSkillsUsageDto(u: SkillsUsage): SkillsUsageDto` (`tokensPerRun = uses === 0 ? 0 : Math.round(tokens/uses)`, `tokensPerWeek = Math.round(tokens / (days/7))`; sumy z elementów).

- [ ] **Step 1: Napisz testy (czerwone)** w `skill-usage.test.ts` z `vi.mock` na `@/lib/claude-logs/skill-usage` i `@/contexts/bc_arsenal/services`:
  - „zlicza użycia i tokeny per skill, sortuje malejąco po uses”.
  - „dodaje skille Arsenału bez użyć z uses 0”.
  - „skill spoza Arsenału ma slug null”.
  - „dopasowuje nazwę z logu do sluga Arsenału (wielkość liter, wiodący /)”.
  - W `schemas.test.ts`: `toSkillsUsageDto` — `tokensPerRun === 0` przy `uses 0`; `tokensPerWeek` dla `days 30` to `round(tokens / (30/7))`; domyślne `days` to `30`; `days=5` odrzucone.
- [ ] **Step 2: Uruchom** `npx vitest run tests/unit/contexts/bc_map` — oczekiwane: FAIL.
- [ ] **Step 3: Zaimplementuj** funkcje i typy z bloku Interfaces. Cache TTL (np. 60 s) trzymaj w `services/skillUsage.ts` po kluczu `days`; `refresh: true` go pomija.
- [ ] **Step 4: Uruchom** testy z kroku 2 i `npx tsc --noEmit` — PASS.
- [ ] **Step 5: Commit** (`feat(bc_map): agregacja użycia skilli z logów`).

---

### Task 3: Trasa `GET /api/map/skills-usage`

**Files:**

- Create: `app/api/map/skills-usage/route.ts`
- Modify: `contexts/bc_map/router.ts`
- Test: `tests/unit/contexts/bc_map/router.test.ts` (dopisz)

**Interfaces:**

- Consumes: `getSkillsUsage`, `MapSkillsUsageQuerySchema`, `toSkillsUsageDto` z Task 2.
- Produces: `getMapSkillsUsage(request: NextRequest): Promise<NextResponse>` (zły `days` → 400 `{ error }`; błąd serwisu → `handleServiceError`); trasa `GET /api/map/skills-usage?days=7|30&refresh=1`.

- [ ] **Step 1: Test (czerwony)** w `router.test.ts` (rozszerz `vi.mock` o `getSkillsUsage`): „200 i DTO dla ?days=7”, „domyślnie days 30”, „400 dla days=5”, „refresh=1 przekazuje refresh do serwisu”, „błąd serwisu → status błędu bez ścieżek”.
- [ ] **Step 2: Uruchom** `npx vitest run tests/unit/contexts/bc_map/router.test.ts` — FAIL.
- [ ] **Step 3: Zaimplementuj** `getMapSkillsUsage` w `router.ts`; `route.ts` = `export { getMapSkillsUsage as GET } from "@/contexts/bc_map/router";` + `export const dynamic = "force-dynamic";` (jak `app/api/map/agents/route.ts`; pilnuje tego `api-routes-dynamic.static.test.ts`, choć handler z argumentem go nie wymaga).
- [ ] **Step 4: Uruchom** `npx vitest run tests/unit/contexts/bc_map tests/unit/api-routes-dynamic.static.test.ts tests/unit/architecture.static.test.ts` — PASS (jeśli architektura pęka, popraw kod, nie test).
- [ ] **Step 5: Commit** (`feat(api): GET /api/map/skills-usage`).

---

### Task 4: Logika widoku i komponent `SkillsUsageView`

**Files:**

- Create: `src/features/map/orb/skillsUsageView.ts`, `src/features/map/orb/SkillsUsageView.tsx`
- Modify: `src/features/map/orb/orb.css`, `src/i18n/locales/pl/map.ts`, `src/i18n/locales/en/map.ts`
- Test: `tests/unit/features/map/skillsUsageView.test.ts`, `tests/unit/features/map/SkillsUsageView.test.tsx`

**Interfaces:**

- Consumes: `SkillsUsageDto`, `SkillUsageDto` z `@/contexts/bc_map/schemas` (tylko `schemas`).
- Produces:
  - `skillsUsageView.ts`: `type Measure = "uses" | "perWeek" | "perRun"`; `measureValue(item: SkillUsageDto, m: Measure): number`; `rankSkills(items: SkillUsageDto[], m: Measure, onlyUsed: boolean): SkillUsageDto[]` (malejąco po mierze, remis alfabetycznie; `onlyUsed` odfiltrowuje `uses === 0`); `packCircles(items, m, size: { w: number; h: number }): { item: SkillUsageDto; x: number; y: number; r: number }[]` (pole proporcjonalne do miary przez `d3.pack` jak `layouts/pack2d.ts`; miara 0 → minimalny promień).
  - `SkillsUsageView` props: `{ data: SkillsUsageDto | null; error: boolean; days: 7 | 30; onDays: (d: 7 | 30) => void; onRefresh: () => void; onOpenSkill: (slug: string, name: string) => void }`.

- [ ] **Step 1: Testy (czerwone).** `skillsUsageView.test.ts`: „rankSkills sortuje po wybranej mierze”, „onlyUsed ukrywa uses 0”, „packCircles: większa miara → większy promień, miara 0 → promień minimalny > 0”. `SkillsUsageView.test.tsx` (Testing Library): „pokazuje pasek podsumowania z liczbą dni, tokenami i użyciami”, „przełącznik Używane/Wszystkie zmienia liczbę wierszy”, „lewy przełącznik zmienia kolejność listy i koła naraz”, „klik wiersza ze slugiem woła onOpenSkill”, „wiersz bez sluga nie jest przyciskiem”, „stan: brak danych (error)” i „Używane bez użyć → osobny komunikat”, „pod paskiem widać `N użyć · X tok`, nad paskiem liczbę użyć”.
- [ ] **Step 2: Uruchom** `npx vitest run tests/unit/features/map` — FAIL.
- [ ] **Step 3: Zaimplementuj** moduły według Interfaces. Układ jak na zrzutach: góra = pasek podsumowania + przełączniki 7/30 i Używane/Wszystkie (po prawej) oraz Najczęściej/Tokeny tygodniowo/Tokeny w runie (po lewej); pod nimi dwie kolumny: koła (SVG, nazwa i `N użyć` w kole, jeśli promień pozwala) i lista z suwakiem (`overflow-y: auto`, wysokość = reszta okna). Podpis „szacunek” przy tokenach. Klucze i18n (PL i EN) dodaj w `map.ts`; styl w `orb.css`, kolory z tokenów motywu Mapy.
- [ ] **Step 4: Uruchom** testy z kroku 2, `npx vitest run tests/unit/i18n`, `npx tsc --noEmit`, `npm run lint` — PASS.
- [ ] **Step 5: Commit** (`feat(map): widok użycia skilli`).

---

### Task 5: Integracja w `KnowledgeMap` (przycisk, Escape, pauza sceny, mock)

**Files:**

- Modify: `src/features/map/orb/KnowledgeMap.tsx`, `src/features/map/orb/NotePanel.tsx`, `src/features/map/orb/scene/OrbScene.ts`, `src/features/map/orb/mockGraph.ts` (dane zastępcze widoku), `src/i18n/locales/{pl,en}/map.ts` (usuń `orbSkillsListAria`, jeśli nieużywany)
- Test: `tests/unit/features/map/` (istniejące testy `NotePanel`/`KnowledgeMap` zaktualizuj), `tests/e2e/map-orb.spec.ts`

**Interfaces:**

- Consumes: `SkillsUsageView`, `apiFetch("/api/map/skills-usage?days=…")`, `previewSkill(slug, name)` (istnieje w `KnowledgeMap.tsx`).
- Produces: `OrbScene.setPaused(paused: boolean): void` (wstrzymuje pętlę `requestAnimationFrame` i wznawia bez utraty stanu kamery).

- [ ] **Step 1: Testy (czerwone).** Jednostkowo: „klik Skille pokazuje widok i nie otwiera panelu `kind: skills`”, „drugi klik Skille wraca do mapy”, „Escape zamyka widok”, „`NotePanel` nie obsługuje już `kind: "skills"`, ale `skillGroup` działa”, „tryb mock daje dane zastępcze bez wywołania API”. E2E w `map-orb.spec.ts`: „klik Skille pokazuje koła i listę (mock), przełącznik 7/30 zmienia podsumowanie, powrót przyciskiem wraca do mapy z działającym canvasem”.
- [ ] **Step 2: Uruchom** `npx vitest run tests/unit/features/map` — FAIL.
- [ ] **Step 3: Zaimplementuj.** `KnowledgeMap.tsx`: stan `view: "map" | "skills"`; przycisk „Skille” przełącza `view` (zamiast `setPanel({ kind: "skills" })`), `Escape` (istniejący handler) zamyka też widok; przy `view === "skills"` wołaj `scene.setPaused(true)`, po powrocie `false`; widok leży nad canvasem i łapie zdarzenia wskaźnika, `SkillRing2d` ukryj. Dane: `apiFetch` na zmianę `days` i na „odśwież” (`refresh=1`). `NotePanel.tsx`: usuń tylko gałąź `kind: "skills"` (`skillGroup` zostaje). `OrbScene.ts`: dodaj `setPaused` przy istniejącej pętli rAF.
- [ ] **Step 4: Uruchom** `npx vitest run tests/unit/features/map`, `npx tsc --noEmit`, `npm run lint`, `npm run test:e2e -- map-orb` — PASS.
- [ ] **Step 5: Commit** (`feat(map): przycisk Skille otwiera widok użycia zamiast panelu`).

---

### Task 6: Dokumentacja i pełna weryfikacja

**Files:**

- Modify: `~/projects/Brain_7224/NEXUS/Vault/Projects/monolith/index.md` (§ Architektura: dopisz `lib/claude-logs/`: odczyt logów sesji Claude Code do statystyk skilli, tylko odczyt), `docs/superpowers/specs/2026-12-05-mapa-widok-skille-design.md` (jeśli w trakcie zmieniła się decyzja)

- [ ] **Step 1: Pełna weryfikacja.** `/verify build` (tsc + vitest + lint + build przez cursora) i `npm run test:e2e`; „przeszło” tylko gdy każda pozycja ma `exit 0`.
- [ ] **Step 2: Ręczny odbiór** na dev 3100 (tylko odczyt): klik Skille, 7/30 dni, Używane/Wszystkie, trzy miary, suwak listy, klik w koło otwiera podgląd, Escape wraca, czas pierwszego wczytania logów jest akceptowalny; poproś użytkownika o zrzut.
- [ ] **Step 3: Karta projektu w NEXUS** (commit i push od razu, reguła „NEXUS: push automatycznie”); jeśli test architektury wymaga zmiany, osobny commit.
- [ ] **Step 4: Checklista PR:** kod nie woła modelu, więc BEZP-1..10 nie dotyczy; wpisz to w opisie PR. Pomocnik `agy` robi review diffa (`--role review`).

## Aneks (2026-12-05)

Kod jest nowszy niż ten plan: „Skille” to trzeci przycisk i tryb sceny (`OrbScene.setSkillsMode`, `uSkills`), bez nakładki i bez `setPaused`; koła w skali 0,5. Obowiązuje aneks w specu.
