# Kuźnia, etap 1: plan wdrożenia

> **Dla wykonawcy:** wymagany skill: subagent-driven-development (zalecany) albo executing-plans. Kroki mają checkboxy (`- [ ]`).
> Zasady pracy: TDD (czerwony test, potem kod), `minimalny-kod` przed każdym kodem, dowód w commicie (`tsc`, `vitest (N testów)`, lint, exit 0).

**Cel:** podaplikacja Kuźnia (osobne repo, port 3103): karty usprawnień z `Vault/Kuznia/cards/`, koszyk, „Analizuj” (prompt z liczb + pomiar „było / jest”), werdykt klikiem.

**Architektura:** kopia układu Design OS (`../DesignOS`): `contexts/bc_kuznia/` (pięć plików), `lib/{errors,http,vault}`, `lib/claude-logs/` (nowe: liczniki), `proxy.ts` ze strażnikiem hosta. Aplikacja nie woła modelu; karty tworzy sesja Claude Code, aplikacja zmienia tylko `status`, `verdict`, `note`, `latest`.

**Stack:** Next.js 16, React 19, TypeScript 6, zod 4, yaml, Vitest 5 + Testing Library, Tailwind 4, lucide-react (jak `../DesignOS/package.json`).

**Spec:** `docs/superpowers/specs/2026-12-05-kuznia-etap-1-design.md` (w repo Monolith). Wzorzec struktury i testów: `docs/superpowers/specs/2026-12-02-design-os-design.md` oraz kod `../DesignOS`.

## Global Constraints

- Repo `~/projects/Brain_7224/Kuznia`, tylko lokalne (`git init`, bez zdalnego repo).
- Port **3103**, serwer `-H 127.0.0.1`; obcy `Host` i zapisy bez `X-Nexus-Client: 1` odrzucone (jak `DesignOS/proxy.ts`).
- Zapisy aplikacji tylko do `<NEXUS_VAULT_PATH>/Kuznia/`; zapis atomowy (plik tymczasowy w tym samym katalogu + `rename`).
- Aplikacja nie woła modelu; bez `dangerouslySetInnerHTML`; karty renderowane jako tekst.
- Testy tylko na tymczasowym vaulcie (`tests/helpers/tempVault.ts`) i zamrożonych fixture `.jsonl`; nigdy na prawdziwym vaulcie ani `~/.claude`.
- Okno pomiaru 7 dni. Liczniki: `msg_push_pr_merge`, `msg_kb_source`, `clear_count` (reguły w spec, sekcja „Liczniki”).
- Karta bez dowodu nie istnieje; brak pól wysiłek/priorytet/oszczędność tokenów. Kolejność: `created` malejąco.
- Limit kart w prompcie: pierwsza analiza (brak plików w `cards/`) bez limitu, kolejne najwyżej 10.
- Wygląd: motyw z `../DesignOS/DESIGN.md` (`#121316`, `#181a1f`, `#2a2d35`, `#e8e9ec`, `#9094a0`, akcent `#8fb4ff`, błąd `#ff8a80`).
- Teksty UI po polsku, w jednym słowniku `src/i18n/pl.ts`.
- Zmiany testu architektury zawsze osobnym commitem. Test z Design OS wymusza: dokładnie pięć plików w `contexts/bc_kuznia/`, `fs` tylko w `lib/vault` i `lib/claude-logs` (wyjątek dopisany w Zadaniu 8), UI importuje z kontekstu tylko `schemas.ts`.
- Sekcje treści karty to nagłówki Markdown `## Problem`, `## Jak rozwiązać`, `## Potencjalne korzyści` (stałe w `schemas.ts`).
- Testy bez UI mają pierwszą linię `// @vitest-environment node` (domyślne środowisko to jsdom).

## Review Focus

Wejścia i sytuacje, których spec nie opisuje, a które mogą zaszkodzić (każda ma test w zadaniu właścicielu):

1. Plik karty z CRLF, bez frontmattera albo z pustym YAML: lista pokazuje błąd z nazwą pliku, reszta kart działa (Zadanie 2).
2. Uszkodzona linia JSON w logu: pominięta, licznik liczy dalej (Zadanie 4).
3. Karta `done` z `metric`, a zero wiadomości w oknie (mianownik 0): stawka „brak danych”, bez dzielenia przez zero (Zadania 5 i 7).
4. Zapis przerwany błędem: brak pliku `.tmp`, karta zawsze parsowalna; dwa PATCH-e na różne karty nie psują się nawzajem (Zadanie 3).
5. `id` w URL z `..`, `/` albo niezgodne z nazwą pliku: 400, żadnego odczytu poza `Kuznia/cards/` (Zadania 3 i 6).

## Struktura plików (repo `Kuznia`)

| Plik                                                                                  | Odpowiada za                                                                                                                             |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/errors.ts`, `lib/http/{apiError,localGuard}.ts`, `proxy.ts`                      | kopie z Design OS (błędy domeny, strażnik hosta)                                                                                         |
| `lib/vault/{frontmatter,vault}.ts`                                                    | root `Kuznia/`, `resolveInKuznia`, odczyt, zapis atomowy, lista plików, `readRegistryYaml()`                                             |
| `lib/claude-logs/projects.ts`                                                         | które katalogi logów wolno czytać (rejestr, `owner`, równość nazwy)                                                                      |
| `lib/claude-logs/counters.ts`                                                         | trzy liczniki + mianowniki                                                                                                               |
| `contexts/bc_kuznia/{schemas,models,repositories,services,router}.ts`                 | dokładnie te pięć plików: karty, pomiar, prompt (szablon w `services.ts`), koszyk, handlery HTTP; `CardDto` i `splitBody` w `schemas.ts` |
| `app/api/{cards,cards/[id],analyze,cart}/route.ts`                                    | tylko re-eksport handlerów                                                                                                               |
| `src/features/kuznia/*`, `src/i18n/pl.ts`, `app/{layout,page}.tsx`, `app/globals.css` | UI                                                                                                                                       |
| `tests/helpers/tempVault.ts`, `tests/helpers/logFixtures.ts`, `tests/unit/**`         | testy                                                                                                                                    |

---

### Zadanie 1: Szkielet repo, strażnik, vault

**Files:**

- Create (kopie z `../DesignOS`, bez `node_modules`, `.next`, `.env`, `wzorce`, `src/` Design OS): `package.json`, `tsconfig.json`, `next.config.mjs`, `postcss.config.mjs`, `eslint.config.mjs`, `vitest.config.ts`, `.gitignore`, `.npmrc`, `.env.example`, `lib/errors.ts`, `lib/http/*`, `lib/vault/frontmatter.ts`, `proxy.ts`, `app/api/entries/route.ts` (tylko jako wzór re-eksportu, nie kopiuj), `tests/setup.ts`, `tests/helpers/tempVault.ts`, `tests/unit/proxy.test.ts`, `tests/unit/vault.test.ts` (przycięty), `CLAUDE.md`, `README.md`
- Create: `lib/vault/vault.ts` (z `DesignOS/lib/vault/vault.ts`, root `Kuznia`)

**Interfaces:**

- Produces: `getKuzniaRoot(): string`; `readRegistryYaml(): string` (czyta stałą ścieżkę `<NEXUS_VAULT_PATH>/Projects/_registry.yaml`, tylko odczyt, brak pliku → `DomainError(404)`); `resolveInKuznia(rel: string): string`; `readText(rel): string | null`; `writeTextAtomic(rel: string, text: string): void`; `listFiles(relDir: string): string[]` (nazwy plików, `[]` gdy katalog nie istnieje); `setupTempVault(): TempVault`; `DomainError(message, statusCode)`; `checkRequest(GuardInput): GuardResult`.

- [ ] **Krok 1:** `mkdir ~/projects/Brain_7224/Kuznia && cd` tam, `git init`, skopiuj pliki z listy. W `package.json`: `"name": "kuznia"`, skrypty `dev`/`start` z `-p 3103 -H 127.0.0.1`; usuń `prepare`, `husky` i `lint-staged` (nie kopiujemy `.husky`); w `tsconfig.json` zostaw `include` z `next-env.d.ts` (plik powstaje przy pierwszym `next dev`/`build`); wytnij wpisy `.next-e2e` i `tests/e2e`. `.env.example` z `NEXUS_VAULT_PATH`. `CLAUDE.md`: jak `../DesignOS/CLAUDE.md`, z odsyłaczem do spec i planu w Monolith, port 3103, „zapisy tylko do `Vault/Kuznia/`”.
- [ ] **Krok 2:** `npm install` (zachowaj `.npmrc` z Design OS). Przytnij `tests/unit/vault.test.ts` do funkcji z Interfaces (`resolveInKuznia`, `readText`, `writeTextAtomic`, `listFiles`, `readRegistryYaml`); usuń testy bajtów i `assets/` (`readBytes`, `writeBytesNew`, `listDir`, `deleteFile` nie wchodzą do Kuźni). Uruchom `npx vitest run`: `proxy.test.ts` zielony, testy vaulta czerwone (brak `vault.ts`).
- [ ] **Krok 3:** Napisz `lib/vault/vault.ts`: te same reguły co Design OS (odrzuca `..`, `.`, puste segmenty, `\`, ścieżki bezwzględne, symlinki poza `Kuznia/`; brak `NEXUS_VAULT_PATH` → `DomainError(…, 500)`), root = `<vault>/Kuznia`; dodaj `listFiles`. Testy w `vault.test.ts`: `resolveInKuznia("../x")` rzuca 400; `writeTextAtomic("cards/a.md","x")` tworzy plik i nie zostawia `*.tmp`; `listFiles("cards")` na brakującym katalogu → `[]`; `readRegistryYaml()` zwraca treść pliku z tymczasowego vaulta, a bez pliku rzuca 404; zapis, w którym `rename` rzuca, usuwa `*.tmp` (mock `fs.renameSync`).
- [ ] **Krok 4:** `npx tsc --noEmit && npx vitest run && npm run lint` → exit 0. Krótki `README.md` (jak uruchomić, port, `.env`). Sprawdź ręcznie `npm run dev` nasłuchuje na `127.0.0.1:3103` (Ctrl+C po sprawdzeniu).
- [ ] **Krok 5:** Commit: `git add -A && git commit -m "chore: szkielet Kuźni (kopia wzorców Design OS), vault Kuznia/, strażnik hosta"`.

---

### Zadanie 2: Schemat karty i odczyt kart

**Files:**

- Create: `contexts/bc_kuznia/schemas.ts`, `contexts/bc_kuznia/models.ts`, `contexts/bc_kuznia/repositories.ts`
- Test: `tests/unit/kuznia/cards.repository.test.ts`

**Interfaces:**

- Consumes: `readText`, `listFiles`, `parseFrontmatter` (Zadanie 1).
- Produces (`schemas.ts`): `CARD_SECTIONS = ["apps","routines","memory","skills"] as const`; `CARD_STATUSES = ["new","cart","done","skipped"] as const`; `VERDICTS = ["dziala","pusta"] as const`; `METRIC_IDS = ["msg_push_pr_merge","msg_kb_source","clear_count"] as const`; `measurementSchema = z.strictObject({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), window_days: z.number().int().positive(), value: z.number().int().min(0), denominator: z.number().int().min(0) })`; `BODY_SECTIONS = { problem: "Problem", solution: "Jak rozwiązać", benefits: "Potencjalne korzyści" }` (nagłówki `## …` w treści karty); `splitBody(body: string): { problem: string; solution: string; benefits: string; rest: string }` (brak nagłówka → pusty string, a cała treść bez nagłówków w `rest`); `CardDto = CardMeta & { body: string }`; `cardMetaSchema` (`z.strictObject`: `id` `/^[a-z0-9-]{1,60}$/`, `created` data, `section`, `title` max 120, `status`, `verdict` null|VERDICTS, `note` max 2000 domyślnie `""`, `metric` opcjonalny, `baseline` opcjonalny, `latest` measurement|null domyślnie null, `touches` `string[]` bez `..` i bez `/` na początku, `evidence` niepusty string); `.refine`: `metric` i `baseline` występują razem; `patchSchema`; typy `CardMeta`, `Measurement`, `MetricId`.
- Produces (`models.ts`): `type Card = { meta: CardMeta; body: string }`; `type CardEntry = { ok: true; card: Card } | { ok: false; file: string; error: string }`.
- Produces (`repositories.ts`): `listCardEntries(): CardEntry[]` (sort: `created` malejąco, potem `id`; pliki błędne na końcu); `readCard(id: string): Card | null` (rzuca `DomainError(400)` dla `id` spoza wzorca).

- [ ] **Krok 1:** Napisz testy (tymczasowy vault): (a) karta z przykładu w spec (sekcja „Format karty”) → `ok: true`, `meta.id === "skrot-push-pr-merge"`; (b) plik z CRLF w nagłówku → `ok: true`; (c) plik bez frontmattera, z pustym YAML i z nieznanym polem `priority: high` → `ok: false` z `file` równym nazwie pliku, a inna poprawna karta nadal na liście; (d) `id` w nagłówku różne od nazwy pliku → `ok: false`; (e) `metric` bez `baseline` → `ok: false`; (f) dwie karty o różnym `created` → nowsza pierwsza; (g) brak katalogu `cards/` → `[]`; (h) `touches: ["../x"]` i `["/etc"]` → `ok: false`; (i) `readCard("../x")` rzuca 400; (j) `splitBody` rozdziela trzy sekcje, a treść bez nagłówków trafia do `rest`.
- [ ] **Krok 2:** `npx vitest run tests/unit/kuznia/cards.repository.test.ts` → FAIL (brak modułów).
- [ ] **Krok 3:** Zaimplementuj schematy, modele i repozytorium według Interfaces. Plik karty: `cards/<id>.md`, `.md` tylko; treść po frontmatterze bez zmian w `body`.
- [ ] **Krok 4:** testy PASS; `npx tsc --noEmit && npm run lint` exit 0.
- [ ] **Krok 5:** Commit: `feat(kuznia): schemat karty i odczyt kart z Vault/Kuznia/cards`.

---

### Zadanie 3: Zmiana karty (status, werdykt, notatka)

**Files:**

- Modify: `contexts/bc_kuznia/repositories.ts` (dodaj `writeCard`), Create: `contexts/bc_kuznia/services.ts`
- Test: `tests/unit/kuznia/cards.service.test.ts`

**Interfaces:**

- Consumes: `readCard`, `listCardEntries`, `writeTextAtomic`, `formatFrontmatter`, `patchSchema`.
- Produces: `writeCard(card: Card): void` (zapis tylko `cards/<meta.id>.md`); `patchCard(id: string, patch: { status?: CardStatus; verdict?: Verdict | null; note?: string }): Card` (rzuca `DomainError(404)` dla nieznanej karty, `422` dla werdyktu przy `status !== "done"`).

- [ ] **Krok 1:** Testy: (a) zmiana `status` na `cart` zmienia dokładnie jeden plik (porównaj pliki w `cards/` przed i po, reszta bajt w bajt) i nie rusza `body`; (b) `note` dłuższa niż 2000 → błąd walidacji; (c) `verdict: "dziala"` na karcie `status: new` → 422, plik bez zmian; na karcie `done` → zapis; (d) zmiana statusu z `done` na `cart` zeruje `verdict` na `null`; (e) nieznane `id` → 404; `../x` → 400; (f) zapis przerwany (mock `fs.renameSync` rzuca) → plik karty bez zmian i brak `*.tmp`; (g) dwa kolejne `patchCard` na dwóch kartach zmieniają tylko swoje pliki; (h) werdykt wolno ustawić na każdej karcie `done`, także bez `metric` i bez `latest` (ocena ręczna).
- [ ] **Krok 2:** uruchom plik testowy → FAIL.
- [ ] **Krok 3:** Zaimplementuj `writeCard` (nagłówek przez `formatFrontmatter`, kolejność kluczy jak w spec) i `patchCard`. Nigdy nie zmieniaj `id`, `created`, `metric`, `baseline`, `touches`, `evidence`.
- [ ] **Krok 4:** testy PASS; tsc i lint exit 0.
- [ ] **Krok 5:** Commit: `feat(kuznia): zmiana statusu, werdyktu i notatki karty`.

---

### Zadanie 4: Liczniki z logów sesji

**Files:**

- Create: `lib/claude-logs/projects.ts`, `lib/claude-logs/counters.ts`, `tests/helpers/logFixtures.ts`
- Test: `tests/unit/claude-logs/projects.test.ts`, `tests/unit/claude-logs/counters.test.ts`

**Interfaces:**

- Produces (`projects.ts`): `encodeProjectDir(absPath: string): string` (każdy znak spoza `[A-Za-z0-9]` zamieniony na `-`; zweryfikuj na realnych nazwach katalogów w `~/.claude/projects/`, np. `/home/u/projects/Brain_7224/Monolith` → `-home-u-projects-Brain-7224-Monolith`); `allowedLogDirs(logsRoot: string, registryYaml: string, home: string): string[]` (bezwzględne ścieżki katalogów logów, tylko ze zwykłych katalogów, bez symlinków).
- Produces (`counters.ts`): `type CounterValue = { value: number; denominator: number }`; `computeCounters(dirs: string[], now: Date, windowDays: number): Record<MetricId, CounterValue>`.
- Produces (`logFixtures.ts`): `writeSession(root: string, dir: string, name: string, lines: object[]): void`.

Reguły `allowedLogDirs`: **dokładna równość** nazwy katalogu z `encodeProjectDir(local_path z rozwiniętym ~)` (bez dopasowania przez prefiks; worktrees i katalogi bez wpisu są pomijane, to znana strata przy bezpiecznym domyślnym). Wolno tylko, gdy **każdy** wpis rejestru o tej samej zakodowanej nazwie ma `owner: personal` albo brak pola `owner` (remis `_` / `-` rozstrzyga ostrożnie: jeden wpis nie-osobisty blokuje). `owner` o każdej innej wartości i symlinki są pomijane. Projekt `monolith` ma w rejestrze brak pola `owner`, więc brak = osobisty.

Reguły liczników (stałe w jednym miejscu, `COUNTER_RULES`): wiersz uwzględniany, gdy `type === "user"`, `isSidechain` jest fałszem (w realnych logach klucz `isSidechain: false` jest zawsze obecny; fixture też go ustawia), `timestamp` w oknie, a treść to tekst (string albo tablica z częściami `type: "text"`; część `tool_result` wyklucza wiersz). **Wiadomość wpisana przez użytkownika** (do `msg_*` i ich mianowników) to taka, która nie ma `isMeta: true`, a jej tekst nie zaczyna się od `<` ani od `Base directory for this skill`; wiersze komend (`<command-name>…`) i ostrzeżenia `<local-command-caveat>` do mianownika nie wchodzą. Przed zamrożeniem reguły sprawdź ją na jednym małym realnym pliku `.jsonl` (bez przepisywania treści do repo). `msg_push_pr_merge`: tekst < 200 znaków, pasuje `/\b(push|pr|merge|merguj)\b/i`; mianownik: wszystkie wiadomości tekstowe w oknie. `msg_kb_source`: `/czy coś z tego/i`; ten sam mianownik. `clear_count`: wiersze z `<command-name>/clear</command-name>` (bez wierszy `isMeta`); mianownik: liczba plików `*.jsonl` bezpośrednio w katalogu logów (bez podkatalogów, więc bez podagentów), które mają co najmniej jeden wiersz w oknie.

- [ ] **Krok 1:** Testy `projects.test.ts`: (a) kodowanie na trzech realnych przykładach; (b) rejestr z trzema projektami (brak `owner`, `owner: personal`, `owner: work`) i katalogami logów: dozwolone dwa pierwsze, `work` nie; (c) worktree `<dir>-skille` projektu osobistego jest pomijany (równość, nie prefiks); symlink do katalogu pominięty; (d) katalog bez wpisu w rejestrze i katalog z `owner: inne` pominięte; (e) dwa wpisy rejestru o tej samej zakodowanej nazwie, jeden `owner: work`: katalog pominięty.
- [ ] **Krok 2:** Testy `counters.test.ts` na fixture: (a) dokładne wartości i mianowniki dla zamrożonego zestawu (po 2 wiadomości na licznik, jedna poza oknem, jedna `tool_result`, jedna `isSidechain`, jedna dłuższa niż 200 znaków, wiersz z błędnym JSON); (b) plik w podkatalogu `subagents/` nie wchodzi do mianownika `clear_count`; (c) puste okno → `{value: 0, denominator: 0}`; (d) wiersz `isMeta` z `<local-command-caveat>` i wiersz komendy `/clear` nie zwiększają mianownika `msg_*`, a `clear_count` liczy tylko komendę; (e) symlink do pliku `.jsonl` jest pominięty; (f) **kanarek**: sesja w katalogu projektu `work` ze słowem `push` nie wpływa na żadną wartość po przejściu przez `allowedLogDirs`.
- [ ] **Krok 3:** uruchom testy → FAIL; zaimplementuj. Odczyt strumieniowy po liniach, `JSON.parse` w `try/catch` (błędna linia pomijana), bez symlinków (`lstat`), tylko odczyt. Do wyniku nigdy nie trafia treść wiadomości.
- [ ] **Krok 4:** testy PASS; tsc i lint exit 0.
- [ ] **Krok 5:** Commit: `feat(kuznia): liczniki z logów sesji z filtrem projektów work`.

---

### Zadanie 5: Analiza: pomiar i prompt

**Files:**

- Modify: `contexts/bc_kuznia/services.ts` (szablon promptu jako stała w tym pliku; `services.ts` nie czyta plików, tylko woła `lib/*` i `repositories`)
- Test: `tests/unit/kuznia/analyze.service.test.ts`

**Interfaces:**

- Consumes: `computeCounters`, `allowedLogDirs`, `readRegistryYaml` (Zadanie 1), `listCardEntries`, `writeCard`, `splitBody`.
- Produces: `buildPrompt(input: { counters: Record<MetricId, CounterValue>; existingIds: string[]; firstRun: boolean; today: string }): string`; `analyze(now: Date, env?: { logsRoot?: string; home?: string }): { prompt: string; updated: string[]; counters: Record<MetricId, CounterValue> }` (domyślnie `~/.claude/projects` i `os.homedir()`; rejestr z `<vault>/Projects/_registry.yaml`); `buildCart(): string`.

Treść promptu (szablon w `services.ts`, po polsku): rola, jedyne dane to id liczników z wartościami i mianownikami oraz lista `id` istniejących kart; polecenie przejrzenia sposobu pracy i zapisania propozycji jako pliki `Vault/Kuznia/cards/<id>.md` w formacie ze spec (z przykładem nagłówka), każda karta z nagłówkami `## Problem`, `## Jak rozwiązać`, `## Potencjalne korzyści`, bez zgadywanych liczb; zakaz zmian w systemie bez wyraźnej zgody; **reguły prywatności**: pomiń projekty `owner: work` i katalog `Work/`, niczego nie cytuj z sesji ani plików, w `evidence` podawaj wyłącznie liczby (`Vault/Kuznia/` jest w `.gitignore` NEXUS, ale reguły zostają jako druga warstwa); `baseline` skopiuj z bloku liczników dosłownie (`date` = dziś, `window_days: 7`); nagłówek przykładowy z samymi wartościami zastępczymi (np. `<liczba>`), bez realnych liczb; `firstRun` → „bez limitu liczby kart”, w przeciwnym razie „najwyżej 10 nowych kart”.

- [ ] **Krok 1:** Testy: (a) `firstRun` jest `true`, gdy `cards/` puste lub nieistniejące, i prompt zawiera frazę „bez limitu”; przy istniejącej karcie `false` i fraza „najwyżej 10”; (b) prompt zawiera wartości liczników z fixture, listę istniejących `id` oraz reguły prywatności (frazy „owner: work”, „nie cytuj”, „tylko liczby”) i instrukcję kopiowania `baseline`, a **nie** zawiera tytułów, treści kart, nazw projektów ani kanarka z logu projektu `work`; (c) `analyze` zapisuje `latest` (`date` = dzień `now`, `window_days: 7`) tylko w kartach `done` z `metric` i nie zmienia `verdict`, `status`, `note` ani żadnego innego pliku (porównanie wszystkich plików w vaulcie przed i po); (d) karta `done` z `metric`, gdy mianownik to 0 → `latest` z `denominator: 0` zapisane bez błędu; (e) karta `new` z `metric` pozostaje bez zmian; (f) `buildCart()` zwraca tekst zaczynający się od „Propozycja, wymaga zgody”, z kartami `status: cart` (tytuł, id, część „Jak rozwiązać” z `splitBody`, a gdy jej brak, cała treść; notatka), a przy pustym koszyku komunikat „Koszyk jest pusty”.
- [ ] **Krok 2:** uruchom → FAIL; zaimplementuj. Wywołuj `fs`/logi tylko przez `lib/*`.
- [ ] **Krok 3:** testy PASS; tsc i lint exit 0.
- [ ] **Krok 4:** Commit: `feat(kuznia): analiza (pomiar latest i prompt) oraz tekst koszyka`.

---

### Zadanie 6: Trasy HTTP

**Files:**

- Create: `contexts/bc_kuznia/router.ts`, `app/api/cards/route.ts`, `app/api/cards/[id]/route.ts`, `app/api/analyze/route.ts`, `app/api/cart/route.ts`
- Test: `tests/unit/kuznia/router.test.ts`

**Interfaces:**

- Consumes: `listCardEntries`, `patchCard`, `analyze`, `buildCart`, `DomainError`, wzorzec `apiError` z `lib/http`.
- Produces: `GET /api/cards` → `{ cards: CardDto[] }` (typ `CardDto` z `schemas.ts`), plus `{ errors: { file: string; error: string }[] }`; `PATCH /api/cards/<id>` (ciało zgodne z `patchSchema`) → `CardDto`; `POST /api/analyze` → `{ prompt: string; updated: string[]; counters }`; `GET /api/cart` → `{ text: string }`. Trasy w `app/api/**` tylko re-eksportują handlery z `router.ts` (wzór: `../DesignOS/app/api/entries/route.ts`) i mają `export const dynamic = "force-dynamic"`.

- [ ] **Krok 1:** Testy handlerów (wywołanie funkcji z `Request`): (a) `GET /api/cards` na vaulcie z jedną dobrą i jedną złą kartą → obie sekcje wypełnione; (b) `PATCH` z `{"verdict":"dziala"}` na karcie `done` → 200; z nieznanym polem → 400; na karcie `new` → 422; (c) `PATCH /api/cards/..%2Fx` → 400; (d) `POST /api/analyze` na fixture zwraca prompt i nie zmienia `verdict`; (e) `proxy.ts` (wołany wprost z `NextRequest` na adresie `/api/cards/x`): `PATCH` bez `X-Nexus-Client` i bez `Origin` → 403, z obcym `Host` → 403; 403 daje `proxy.ts`, nie handler.
- [ ] **Krok 2:** uruchom → FAIL; zaimplementuj `router.ts` (parsowanie zod, mapowanie `DomainError` na status, `ZodError` → 400) i cztery pliki tras.
- [ ] **Krok 3:** testy PASS; tsc i lint exit 0; `npm run build` exit 0.
- [ ] **Krok 4:** Commit: `feat(kuznia): trasy API kart, analizy i koszyka`.

---

### Zadanie 7: Interfejs

**Files:**

- Create: `app/layout.tsx`, `app/page.tsx`, `app/globals.css` (motyw jak `../DesignOS/app/globals.css`), `src/i18n/pl.ts`, `src/features/kuznia/{KuzniaApp.tsx,CardTile.tsx,CartPanel.tsx,api.ts}`
- Test: `tests/unit/kuznia/ui.test.tsx`

**Interfaces:**

- Consumes: trasy z Zadania 6.
- Produces: `api.ts` z `fetchCards()`, `patchCard(id, patch)`, `runAnalyze()`, `fetchCart()` (każde żądanie zmieniające stan z `X-Nexus-Client: 1`); `KuzniaApp` (strona główna, lewy pasek sekcji Wszystkie / Apps / Routines / Memory / Skills z licznikami, siatka kart, panel koszyka po prawej, przycisk „Analizuj”).

Zachowanie: karta pokazuje tytuł, trzy części treści (`splitBody`, jako tekst; `rest` pod spodem), dowód, pliki (`touches`), pomiar „było X/A, jest Y/B” (stawka w %, a przy mianowniku 0 „brak danych”), przyciski Do koszyka / Zrobione / Pomiń; karta `done` pokazuje przyciski werdyktu „Działa” / „Pusta zmiana”; w koszyku pole notatki (zapis przy utracie fokusu); „Kopiuj dla agenta” pobiera `/api/cart` i kopiuje do schowka (przy odmowie pokazuje tekst do ręcznego skopiowania); „Analizuj” wywołuje `/api/analyze` i pokazuje prompt z przyciskiem „Kopiuj prompt”; błędne karty wylistowane osobno z nazwą pliku. Wszystkie napisy z `pl.ts`.

- [ ] **Krok 1:** Testy (Testing Library, `fetch` zamockowany): (a) lista kart renderuje tytuł i część „Problem” jako tekst, a ciąg `<img onerror=…>` w treści karty pojawia się jako literalny tekst; (b) filtr sekcji ukrywa karty innych sekcji, a licznik w pasku jest poprawny; (c) „Do koszyka” wysyła `PATCH` z `{status:"cart"}` i `X-Nexus-Client: 1`; (d) przyciski werdyktu tylko dla kart `done` (z pomiarem lub bez), a klik wysyła `{verdict:"dziala"}`; „Pomiń” wysyła `{status:"skipped"}`; (e) pomiar: `value 12, denominator 100` → „12%”, mianownik 0 → „brak danych”, bez `NaN`; (f) „Kopiuj dla agenta” przy odrzuconym `navigator.clipboard.writeText` pokazuje tekst do ręcznego skopiowania; (g) błędna karta widoczna na osobnej liście z nazwą pliku; (h) utrata fokusu pola notatki wysyła `{note:"…"}`; (i) „Analizuj” wywołuje `POST /api/analyze`, pokazuje prompt, a „Kopiuj prompt” zapisuje go do schowka.
- [ ] **Krok 2:** uruchom → FAIL; zaimplementuj UI (ikony `lucide-react`, bez `dangerouslySetInnerHTML`). Użyj `fireEvent`, nie fake timerów.
- [ ] **Krok 3:** testy PASS; tsc, lint, `npm run build` exit 0.
- [ ] **Krok 4:** Commit: `feat(kuznia): interfejs kart, koszyka i analizy`.

---

### Zadanie 8: Test architektury (osobny commit)

**Files:**

- Create: `tests/unit/architecture.static.test.ts` (kopia z `../DesignOS/tests/unit/architecture.static.test.ts`, `bc_design` → `bc_kuznia`, skanowane katalogi: `app`, `contexts`, `lib`, `src`; dopisz `lib/claude-logs` do warstwy, w której wolno `node:fs` (tylko odczyt), bo liczniki muszą czytać logi, a `lib/vault` zostaje jedynym miejscem zapisu)

- [ ] **Krok 1:** Skopiuj i dostosuj test; upewnij się, że reguła zakazu SDK modeli (Design OS ma ją w tym teście) obejmuje też `ollama` i skanuje `package.json`; całego `no-model-api.static.test.ts` z Monolith nie kopiuj.
- [ ] **Krok 2:** `npx vitest run tests/unit/architecture.static.test.ts`. Pękający test naprawiasz **kodem**, nie testem. Jeśli reguła z Design OS nie pasuje do układu Kuźni, zatrzymaj się i zapytaj użytkownika.
- [ ] **Krok 3:** Commit (tylko ten plik): `test(kuznia): test architektury`.

---

### Zadanie 9: Wpięcie w Monolith i odbiór

**Files:**

- Modify (poza repo Kuznia, **tylko po zgodzie użytkownika**): `~/projects/Brain_7224/NEXUS/Vault/Apps/apps.yaml`
- Create: `.env` w repo Kuznia (poza gitem): `NEXUS_VAULT_PATH` na prawdziwy vault; Monolith usuwa tę zmienną ze środowiska uruchamianego procesu (`lib/launch`), więc serwer startowany z zakładki bierze ją z `.env`
- Modify: `README.md` w repo Kuznia (sekcja o uruchomieniu z Monolith)

- [ ] **Krok 1:** Poproś użytkownika o zgodę i dopisz do `apps.yaml` wpis: `id: kuznia`, `name: Kuźnia`, `url: http://127.0.0.1:3103`, `port: 3103`, `icon`, `created: 2026-12-05` (data dnia wdrożenia), `dir: ~/projects/Brain_7224/Kuznia`, `start: npm run dev`. Jeśli `bc_apps` w Monolith odrzuca wpis, popraw wpis, nie kod Monolith.
- [ ] **Krok 2:** Sprawdzenie ręczne (kryterium (f) ze spec): w Monolith otwórz zakładkę Kuźnia; przycisk „Uruchom” startuje serwer; zamknięcie zakładki go zatrzymuje. Zrób zrzut i pokaż użytkownikowi.
- [ ] **Krok 3:** Sprawdzenie ręczne na **kopii** vaulta (nigdy na prawdziwym): wskaż `NEXUS_VAULT_PATH` na katalog tymczasowy, włóż jedną kartę z przykładu spec, przejdź cały obieg: koszyk, kopiuj, zrobione, „Analizuj”, werdykt. Porównaj `msg_push_pr_merge` z ręcznym przeglądem logów tylko co do rzędu wielkości: nowe reguły (równość katalogu, bez `work`, bez worktrees, bez `isMeta`) dają zauważalnie mniejszą liczbę niż wcześniejszy szeroki regex, i to jest oczekiwane.
- [ ] **Krok 4:** `npx tsc --noEmit && npx vitest run && npm run lint && npm run build` exit 0; commit: `docs(kuznia): uruchamianie z Monolith`.

---

## Samokontrola planu

- **Pokrycie spec:** cele (karty, koszyk, prompt, pomiar, werdykt) = Zadania 2–7; liczniki i filtr `work` = 4; format karty = 2; trasy i bezpieczeństwo = 1, 6; limit 10 i pierwsza analiza = 5; apps.yaml i zakładka (f) = 9; kryteria (a)–(e) = testy w 4, 5, 3, 6.
- **Spoza etapu 1:** stałe zbieranie pomysłów z wspólnej pracy (reguła w `CLAUDE.md`, za zgodą) idzie do etapu 2 razem z `uwagi.md`; w etapie 1 karty powstają tylko z „Analizuj”.
- **Kolejność testu architektury:** jest ostatni, bo kopia z Design OS wymaga gotowej struktury `bc_kuznia`; do tego czasu pilnują `tsc`, lint i testy zadań. Można go dodać wcześniej, jeśli użytkownik woli.
- **Spoza planu (celowo, otwarte pytania spec):** wpis `kuznia` w `_registry.yaml` i karta projektu w NEXUS (osobna zgoda), zdalne repo, CI, hooki.
- **Moje decyzje w planie:** brak `owner` w rejestrze = osobisty; dopasowanie katalogów logów tylko przez równość nazwy (worktrees pomijane); werdykt tylko dla kart `done` (z pomiarem lub bez); zmiana statusu z `done` zeruje werdykt; `id` karty musi równać się nazwie pliku; nagłówki sekcji treści jako stałe w `schemas.ts`.
- **Poprawki po review pomocników (agy Hydrogen High, cursor Grok 4.7):** pięć plików w `bc_kuznia` (szablon w `services.ts`), `readRegistryYaml` w `lib/vault`, wyjątek `fs` dla `lib/claude-logs` w teście architektury, równość nazw zamiast prefiksu, filtr `isMeta`, `.env` przy starcie z Monolith, przycisk werdyktu dla każdej karty `done`.
