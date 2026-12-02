# Design OS (etap A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use executing-plans (wybór użytkownika: inline, z pomocnikami `agy` i `cursor`). Kroki mają checkboxy (`- [ ]`).

**Goal:** Nowa aplikacja `DesignOS` (port 3102): półka z inspiracjami wyglądu (kategorie, siatka, podgląd, dodawanie wpisu ze schowka, „Kopiuj dla Claude”), dane w `Vault/Design/`.

**Architecture:** Osobne repo `~/projects/Brain_7224/DesignOS`, wzorzec Monolith skopiowany (bez wspólnej biblioteki): jeden kontekst `contexts/bc_design/` z pięcioma plikami, `lib/vault/` (jedyny dostęp do `fs`), `proxy.ts` + `lib/http/localGuard.ts`. UI w `src/` importuje z kontekstu tylko `schemas.ts`.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind 4, Zod 4, `yaml`, Vitest 5, ESLint 10 (wersje i configi: skopiuj z `~/projects/Brain_7224/Monolith/package.json`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`, `postcss.config.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-02-design-os-design.md` (w repo Monolith). Etap B (pasek w Kokpicie) to osobny spec i plan.

## Global Constraints

- Katalog repo: `~/projects/Brain_7224/DesignOS` (istnieje, pusty, nie jest repo git). Zapisy z sesji Monolith tylko tam; zgoda dotyczy tylko tego projektu.
- Serwer: `next dev -p 3102 -H 127.0.0.1` i `next start -p 3102 -H 127.0.0.1` (skrypty `dev`, `start`).
- Zmienna `NEXUS_VAULT_PATH` (wymagana); zapis wyłącznie pod `Vault/Design/`.
- Format: `categories.yaml` (`version: 1`, `categories: [{id, label}]`), `entries/<id>.md`, `assets/<id>.<ext>`; `id` = 20 znaków `[A-Za-z0-9]`.
- Domyślne 11 kategorii (id → label, w tej kolejności): `layouts` Layouts, `motion` Motion, `infographics` Infographics, `hero-text` Hero text, `3d-objects` 3D objects, `graphics` Graphics, `icons` Icons, `backgrounds` Backgrounds, `broll` Broll, `sound-effects` Sound effects, `music` Music. „All elements” to widok, nie wpis w pliku.
- Wpis: obowiązkowe `id, title, category, preview, source, created`; `source` = `http(s)://…` albo `repo:<projekt>:<ścieżka>`. Opcjonalne (pomijane, nigdy `null`): `tags` (2–4 słowa), `install`, `tokens` (luźna mapa), `needs_code: true`. Sekcje treści: `## Notes`, `## Prompt`, `## Code`.
- Obrazy: PNG, JPEG, WebP, SVG, GIF; max 5 MB; SVG tylko jako `<img>`; ścieżki bez `..` i bez `/` na początku.
- Brak wołania modelu, brak edycji i usuwania wpisu (v1), UI po polsku (bez i18n; YAGNI).
- Zmiany testu architektury w DesignOS: osobny commit (jak w Monolith).
- Kierunek warstw (jak Monolith, struktura-jako-uprzaz): `router → services → repositories → lib/*`; `services` NIE woła `lib/vault` ani `fs`, tylko `repositories`. Kontekst ma dokładnie pięć plików; narzędzia czyste (np. wykrywanie obrazu) leżą w `lib/`.
- Dowody (DOWODY-2): każdy commit z kodem ma w opisie linię `tsc, vitest (N testów), lint: exit 0`. UI kończy się sprawdzeniem w uruchomionej aplikacji (DOWODY-6).
- Zegar i generator `id` wstrzykiwane do `createEntry` (TDD-5), bez `new Date()` i losowości w teście.
- Testy i próbne zapisy tylko na `setupTempVault()` (własny odpowiednik w DesignOS); nigdy na prawdziwym vaulcie.
- Commity po polsku, `feat(design): …`; stopka: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Wklejony plik większy niż 5 MB lub nie będący obrazem (np. `.exe` z nazwą `.png`): odrzucony z czytelnym błędem, nic nie ląduje w `assets/`. (Task 4)
- Zły lub brakujący `categories.yaml` albo wpis z kategorią, której już nie ma: aplikacja nie pada, wpis liczy się w „pominięto N”. (Task 2)
- Plik `entries/*.md` bez frontmattera, z CRLF albo z pustym `tags:`: pominięty lub poprawnie wczytany, reszta siatki działa. (Task 2)
- Żądanie obrazu z `..`, kodowanym `%2e%2e` lub nazwą spoza wzorca: 400/404, nigdy plik spoza `assets/`. (Task 4)
- Brak `NEXUS_VAULT_PATH` albo wpis w `.gitignore` NEXUS utworzony przed pierwszym obrazem: czytelny komunikat zamiast stack trace; wpis w `.gitignore` dopiero w Task 8. (Task 1, 8)

---

### Task 1: Szkielet repo, strażnik żądań, dostęp do vaulta

**Files:**

- Create (w `~/projects/Brain_7224/DesignOS`): `package.json`, `tsconfig.json`, `next.config.mjs`, `postcss.config.mjs`, `eslint.config.mjs`, `vitest.config.ts`, `.gitignore` (wzór: `.gitignore` Monolith: `.next/`, `coverage/`, `.env*`, IDE), `.env.example`, `.npmrc` (`legacy-peer-deps=true`), `.prettierrc`, `.prettierignore`, `.husky/pre-commit` + `lint-staged` w `package.json` (wzór: Monolith), `tests/setup.ts` (import `@testing-library/jest-dom/vitest`), `AGENTS.md` (wzór: Monolith: raport `GOTOWE: …`/`UTKNĄŁEM: …`, blok reguł Next), `.claude/settings.json` (deny `Read`/`Edit` na `.env` i `.env.local`, wg AGENT-8 w `../NEXUS/Vault/Knowledge/kodeks.md`), `proxy.ts`, `lib/http/localGuard.ts`, `lib/errors.ts`, `lib/vault/vault.ts`, `lib/vault/frontmatter.ts`, `tests/helpers/tempVault.ts`, `app/layout.tsx`, `app/globals.css`, `app/page.tsx` (tymczasowo „Design OS”).
- Test: `tests/unit/proxy.test.ts`, `tests/unit/vault.test.ts`.

**Interfaces:**

- Produces:
  - `lib/errors.ts`: `class DomainError extends Error { constructor(message: string, readonly statusCode: number) }`.
  - `lib/vault/vault.ts`: `getDesignRoot(): string` (czyta `NEXUS_VAULT_PATH`, rzuca `DomainError("Ustaw NEXUS_VAULT_PATH…", 500)` gdy brak lub nie jest katalogiem; zwraca `<vault>/Design`); `resolveInDesign(rel: string): string` (rzuca `DomainError(…, 400)` dla `..`, ścieżki bezwzględnej, `\`); `readText(rel): string | null`; `writeTextAtomic(rel, text): void` (plik tymczasowy + `rename`); `writeBytesNew(rel, bytes: Buffer): void` (flaga `wx`, nie nadpisuje); `readBytes(rel): Buffer | null`; `listDir(rel): string[]` (pusta lista, gdy brak katalogu).
  - `lib/vault/frontmatter.ts`: `parseFrontmatter(text): { meta: Record<string, unknown>; body: string } | null`, `formatFrontmatter(meta, body): string` (skopiuj z Monolith `lib/nexus/frontmatter.ts`).
  - `tests/helpers/tempVault.ts`: `setupTempVault(): { root: string; write(rel, text): void; read(rel): string | null }` (skopiuj z Monolith `tests/unit/helpers/tempVault.ts`).

- [ ] **Step 1:** `git init`, skopiuj konfiguracje z Monolith (patrz Tech Stack), ustaw `name: "design-os"`, skrypty `dev`, `start`, `build`, `test:run`, `lint` (`eslint app lib src tests contexts proxy.ts`), skrypty `test` (watch), `format`, `format:check`, `prepare` (husky); zależności jak w Monolith, tylko potrzebne: `next`, `react`, `react-dom`, `zod`, `yaml`, `lucide-react`, `tailwindcss`, `@tailwindcss/postcss`, `vitest`, `typescript`, `@types/{node,react,react-dom}`, `eslint`, `typescript-eslint`, `@vitest/eslint-plugin`, `eslint-config-next`, `eslint-config-prettier`, `prettier`, `husky`, `lint-staged`, `@testing-library/{react,jest-dom,user-event}`, `jsdom`. `npm install`; sprawdź, że `npm run lint` widzi `eslint.config.mjs` skopiowany z Monolith (reguły ASERCJE/TDD z Kodeksu).
- [ ] **Step 2: Failing test** `tests/unit/proxy.test.ts`: skopiuj `tests/unit/proxy.test.ts` z Monolith (import `@/proxy`); `tests/unit/vault.test.ts`:
  - `getDesignRoot` bez `NEXUS_VAULT_PATH` rzuca błąd zawierający `NEXUS_VAULT_PATH`;
  - `resolveInDesign("../x")`, `resolveInDesign("/etc/passwd")`, `resolveInDesign("a\\b")` rzucają `DomainError` ze `statusCode` 400;
  - `writeTextAtomic("categories.yaml","a")` tworzy `<root>/Design/categories.yaml` i nie zostawia plików `*.tmp`;
  - `writeBytesNew` dwa razy na tę samą ścieżkę: drugie wywołanie rzuca, treść pierwszego zostaje.
- [ ] **Step 3:** `npx vitest run tests/unit` → FAIL (brak modułów).
- [ ] **Step 4:** Skopiuj `proxy.ts` i `lib/http/localGuard.ts` z Monolith bez zmian logiki; zaimplementuj `lib/vault/*` wg Interfaces (czysty `node:fs`, tylko w `lib/vault/`).
- [ ] **Step 5:** `npx vitest run` → PASS; `npx tsc --noEmit` i `npm run lint` czyste.
- [ ] **Step 6: Commit** `feat(design): szkielet aplikacji, strażnik żądań, dostęp do vaulta` (pierwszy commit w nowym repo; `.env` w `.gitignore`).

### Task 2: Kategorie i wpisy (odczyt)

**Files:**

- Create: `contexts/bc_design/models.ts`, `schemas.ts`, `repositories.ts`, `services.ts`.
- Test: `tests/unit/design/categories.test.ts`, `tests/unit/design/entries.read.test.ts`.

**Interfaces:**

- Consumes: Task 1 (`readText`, `writeTextAtomic`, `listDir`, `parseFrontmatter`).
- Produces:
  - `models.ts`: `Category {id; label}`, `Entry {id; title; category; preview; source; created; tags: string[]; install?: string; tokens?: Record<string, unknown>; needsCode: boolean; notes: string; prompt: string; code: string}`.
  - `schemas.ts` (bezpieczny dla klienta, bez `node:*`): `CategoryDTO {id,label}`, `EntrySummaryDTO {id,title,category,tags,previewUrl,hasCode}`, `EntryDTO = EntrySummaryDTO & {source,created,install?,tokens?,notes,prompt,code,copyText}`, `EntriesDTO {entries: EntrySummaryDTO[]; skipped: number}`, mapery `toCategoryDTO`, `toSummaryDTO`, `toEntryDTO(entry, copyText)`. `previewUrl = "/api/assets/" + preview`. `hasCode = !needsCode && (code !== "" || prompt !== "")`.
  - `repositories.ts`: `readCategories(): Category[] | null` (null = brak pliku; plik uszkodzony → `DomainError("categories.yaml jest uszkodzony", 500)`), `writeCategories(cats)`, `readEntries(): { entries: Entry[]; invalid: number }` (plik bez frontmattera lub bez obowiązkowego pola lub z `source` spoza wzorca liczy się do `invalid`; `tags` puste/`null` → `[]`; CRLF dozwolone), `readEntry(id): Entry | null`.
  - `services.ts`: `DEFAULT_CATEGORIES: Category[]` (11 z Global Constraints); `listCategories(): Category[]` (gdy brak pliku zapisuje domyślne i je zwraca); `listEntries(opts?: {category?: string; q?: string}): { entries: Entry[]; skipped: number }` (wpis z nieznaną kategorią → `skipped`; sort malejąco po `created`; `q` bez rozróżniania wielkości liter w `title`, `tags`, `notes`); `getEntry(id): Entry` (brak → `DomainError("Nie ma takiego wpisu", 404)`; `id` spoza `^[A-Za-z0-9]{20}$` → 404).

- [ ] **Step 1: Failing tests** (każdy na `setupTempVault()`):
  - brak `categories.yaml`: `listCategories()` zwraca 11 pozycji, pierwsza `{id:"layouts",label:"Layouts"}`, plik `Design/categories.yaml` powstał z `version: 1`;
  - `categories.yaml` = `"{{{"` → `listCategories()` rzuca `DomainError` 500;
  - 3 wpisy (`created` 2026-01-01, 2026-03-01, 2026-02-01): kolejność wyniku `03, 02, 01`;
  - wpis z `category: "nie-ma"` → nie ma go w wyniku, `skipped === 1`; plik bez `---` → `skipped === 2`; reszta ładuje się;
  - `q: "CIEŃ"` znajduje wpis z `title: "Miękki cień"`; `q` po tagu; `q` po `## Notes`;
  - `category: "icons"` zwraca tylko ikony;
  - wpis z `tags:` (pusty) i z CRLF czyta się z `tags: []`;
  - `hasCode`: false dla `needs_code: true`, false dla wpisu bez `## Code`/`## Prompt`, true dla `## Code` z treścią;
  - `getEntry("../../x")` → 404.
- [ ] **Step 2:** uruchom → FAIL.
- [ ] **Step 3:** Zaimplementuj wg Interfaces. Sekcje `## Notes|Prompt|Code` wyciąga jedna funkcja `splitSections(body)` w `repositories.ts` (nagłówek `## ` na początku linii; treść do następnego `## ` lub końca; blok kodu w `## Code` zachowany w całości, w tym ` ` ```).
- [ ] **Step 4:** PASS, `tsc`, `lint`.
- [ ] **Step 5: Commit** `feat(design): kategorie i odczyt wpisów`.

### Task 3: Zapis wpisu i tekst „Kopiuj dla Claude”

**Files:**

- Modify: `contexts/bc_design/repositories.ts`, `services.ts`, `schemas.ts`.
- Test: `tests/unit/design/entries.write.test.ts`, `tests/unit/design/copyText.test.ts`.

**Interfaces:**

- Consumes: Task 2; Task 4 (`saveImage`) wywoływane z `createEntry`; w tym tasku `createEntry` przyjmuje już zwalidowany obraz.
- Produces:
  - `schemas.ts`: `NewEntryInput` (zod): `title` 1–120 znaków po trim, `category` string, `source` (regex `^(https?://\S+|repo:[^:\s]+:\S+)$`), opcjonalne `tags` (tablica 0–4 niepustych słów), `notes`, `prompt`, `code`, `install`, `needsCode` (bool).
  - `repositories.ts`: `writeEntry(entry: Entry): void` (`formatFrontmatter`, pola opcjonalne pomijane gdy puste, `writeTextAtomic`; kolejność sekcji Notes, Prompt, Code; pusta sekcja pomijana).
  - `services.ts`: `createEntry(input: NewEntryInput, image: { bytes: Buffer; ext: string }, deps?: { now?: () => string; newId?: (taken: ReadonlySet<string>) => string }): Entry` (testy podają stałe `now` i `newId`) — `category` musi istnieć (inaczej `DomainError(…, 400)`), nowy `id` przez `generateId` (skopiuj z Monolith `lib/nexus/record-helpers.ts`, 20 znaków, unika kolizji z istniejącymi `id` i plikami w `assets/`), obraz zapisany przez `repositories.writeAsset(id, ext, bytes)` (wewnątrz `writeBytesNew("assets/<id>.<ext>")`), `created = new Date().toISOString()`, `needs_code: true` ustawiane z `needsCode` lub gdy brak `code` i `prompt`. Gdy zapis `.md` się nie uda, obraz jest usuwany (brak sierot).
  - `buildCopyText(entry: Entry, imageAbsPath: string): string` w `services.ts`: układ — linie `Tytuł: …`, `Źródło: …`, `Obraz: <imageAbsPath>`, potem (tylko niepuste) `Notatka:`, `Tokeny:` (YAML), `Instalacja:`, `Prompt:`, `Kod:` (w bloku ```). `imageAbsPath`=`repositories.assetPath(preview)` (`<Design>/assets/<preview>`); `getEntry`/DTO `copyText` składa serwer.

- [ ] **Step 1: Failing tests**:
  - `createEntry` zapisuje `Design/entries/<id>.md` i `Design/assets/<id>.png`, a `getEntry(id)` zwraca ten sam tytuł; `id` ma `/^[A-Za-z0-9]{20}$/`;
  - round-trip: wpis z `tokens: {color: "#fff"}`, `tags: ["cień","miękki"]`, `code` z potrójnym backtickiem w środku wraca bez zmian;
  - nieznana `category` → `DomainError` 400 i brak plików w `assets/`;
  - `source: "javascript:alert(1)"` i `source: "ftp://x"` odrzucone przez `NewEntryInput`; `repo:monolith:src/a.tsx` przyjęte;
  - 5 tagów odrzuconych; `title: "   "` odrzucony;
  - wpis bez `code` i `prompt` ma w pliku `needs_code: true`;
  - `buildCopyText` dla wpisu z notatką i kodem zawiera `Obraz: /…/Design/assets/<id>.png`, nie zawiera `Instalacja:` gdy brak `install`, i ma blok kodu.
- [ ] **Step 2:** FAIL → **Step 3:** implementacja → **Step 4:** PASS, `tsc`, `lint`.
- [ ] **Step 5: Commit** `feat(design): zapis wpisu i tekst dla Claude`.

### Task 4: Obrazy (walidacja i serwowanie)

**Files:**

- Create: `lib/image/detect.ts` (czysta walidacja, bez `fs`; kontekst zostaje przy pięciu plikach).
- Modify: `contexts/bc_design/repositories.ts` (`readAsset(file): Buffer | null`, `writeAsset`, `assetPath`, `deleteAsset`), `contexts/bc_design/services.ts` (`getAsset`).
- Test: `tests/unit/image/detect.test.ts`, `tests/unit/design/assets.test.ts`.

**Interfaces:**

- Produces:
  - `lib/image/detect.ts`: `MAX_IMAGE_BYTES = 5 * 1024 * 1024`; `detectImage(bytes: Buffer): { ext: "png"|"jpg"|"webp"|"svg"|"gif"; mime: string } | null` — po sygnaturze bajtów (PNG `89 50 4E 47`, JPEG `FF D8 FF`, GIF `GIF87a/GIF89a`, WebP `RIFF….WEBP`; SVG: po usunięciu BOM i białych znaków zaczyna się od `<svg` lub `<?xml` i zawiera `<svg`); nie ufa nazwie ani typowi z przeglądarki. `assertImage(bytes): { bytes; ext; mime }` rzuca `DomainError("Plik jest za duży (max 5 MB)", 413)` dla `> MAX_IMAGE_BYTES`, `DomainError("To nie jest obraz (PNG, JPEG, WebP, SVG, GIF)", 400)` dla reszty, w tym pustego pliku.
  - `services.ts`: `getAsset(file: string): { bytes: Buffer; mime: string }` — `file` musi pasować do `^[A-Za-z0-9]{20}\.(png|jpg|webp|svg|gif)$`, inaczej `DomainError("Nie ma takiego pliku", 404)`; brak pliku też 404.

- [ ] **Step 1: Failing tests**: `detectImage` rozpoznaje minimalne nagłówki każdego z 5 formatów (bajty zapisane w teście); odrzuca: pusty bufor, `MZ…` (exe) z nazwą `.png` nieistotną, tekst `<html>`; `assertImage` dla 5 MB + 1 bajt → 413; dokładnie 5 MB poprawnego PNG przechodzi; `getAsset("../../../etc/passwd")`, `getAsset("%2e%2e%2fx.png")`, `getAsset("abc.png")`, `getAsset("<20 znaków>.svg.exe")` → 404; `getAsset` zwraca `mime: "image/svg+xml"` dla `.svg`.
- [ ] **Step 2:** FAIL → **Step 3:** implementacja → **Step 4:** PASS, `tsc`, `lint`.
- [ ] **Step 5: Commit** `feat(design): walidacja i odczyt obrazów`.

### Task 5: Router i trasy HTTP

**Files:**

- Create: `contexts/bc_design/router.ts`, `app/api/categories/route.ts`, `app/api/entries/route.ts`, `app/api/entries/[id]/route.ts`, `app/api/assets/[file]/route.ts`, `lib/http/apiError.ts` (`handleServiceError(err): NextResponse`: `DomainError` → `{error}` ze `statusCode`, reszta → 500 z ogólnym komunikatem, bez stack trace; skopiuj sens z Monolith).
- Test: `tests/unit/design/router.test.ts`.

**Interfaces:**

- Produces (`router.ts`): `getCategories()`, `getEntries(req: Request)` (`?category=&q=`), `getEntryById(req, ctx: {params: Promise<{id: string}>})`, `postEntry(req)` (multipart `FormData`: pole `image` (File) + pola z `NewEntryInput`, `tags` jako lista rozdzielona przecinkami; odpowiedź 201 `EntryDTO`), `getAssetFile(req, ctx: {params: Promise<{file: string}>})`. Odpowiedzi: `GET /api/categories` → `CategoryDTO[]`; `GET /api/entries` → `EntriesDTO`; `GET /api/entries/[id]` → `EntryDTO`; obraz z `Content-Type`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=3600`, a dla SVG dodatkowo `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`. Pliki `app/api/**/route.ts` to tylko re-eksporty plus `export const dynamic = "force-dynamic";`.

- [ ] **Step 1: Failing tests** (wywołują handlery bezpośrednio na temp vaulcie): `GET categories` → 200 i 11 pozycji; `POST` z poprawnym PNG, `title`, `category: "icons"`, `source: "https://21st.dev/x"` → 201 i `id`; następnie `GET entries?category=icons` zwraca ten wpis z `previewUrl` zaczynającym się od `/api/assets/`; `POST` bez pola `image` → 400; `POST` z plikiem tekstowym → 400 i brak plików w `assets/`; `POST` 5 MB + 1 → 413; `GET assets/<id>.svg` ma nagłówek `Content-Security-Policy`; `GET entries/zly` → 404; błąd nieoczekiwany (np. `categories.yaml` = `{{{`) → 500 z `{error}` bez słowa „at ”/stack.
- [ ] **Step 2:** FAIL → **Step 3:** implementacja → **Step 4:** PASS, `tsc`, `lint`.
- [ ] **Step 5: Commit** `feat(design): trasy HTTP półki`.

### Task 6: Test architektury (osobny commit)

**Files:**

- Create: `tests/unit/architecture.static.test.ts`.

- [ ] **Step 1:** Napisz mały test statyczny (wzór: Monolith `tests/unit/architecture.static.test.ts` reguły R3–R6, tylko te): kierunek warstw `router → services → repositories → lib` (`services` nie importuje `lib/vault`, `repositories` nie importuje `services`); `schemas.ts` czysty (bez `node:*`, `next/*`); każdy kontekst ma dokładnie pięć plików; backend (`contexts`, `lib`) nie importuje `src/`; `node:fs`/`node:child_process` importowane wyłącznie w `lib/vault/`, a `lib/vault` importowany tylko z `repositories.ts`; `src/**` importuje z `contexts/` tylko `schemas`; `app/api/**/route.ts` zawiera tylko re-eksport i `dynamic`; `contexts/**` nie importuje `next/*` poza `router.ts`; brak importów SDK modeli (`@anthropic-ai`, `openai`, `@google/genai`) — anty-cel „bez modelu”.
- [ ] **Step 2:** `npx vitest run tests/unit/architecture.static.test.ts` → PASS (jeśli pęka, popraw **kod**, nie test).
- [ ] **Step 3: Commit** `test(design): test statyczny architektury` — osobny commit, bez kodu.

### Task 7: Interfejs (siatka, podgląd, dodawanie)

**Files:**

- Create: `src/features/shelf/Shelf.tsx` (pasek kategorii + wyszukiwanie + liczba kolumn + siatka), `src/features/shelf/EntryTile.tsx`, `src/features/shelf/EntryPreview.tsx`, `src/features/shelf/AddEntryForm.tsx`, `src/features/shelf/api.ts` (fetch z nagłówkiem `X-Nexus-Client: 1`), `src/features/shelf/pasteImage.ts`.
- Modify: `app/page.tsx` (renderuje `Shelf`), `app/globals.css`.
- Test: `tests/unit/shelf/pasteImage.test.ts`, `tests/unit/shelf/Shelf.test.tsx`.

**Interfaces:**

- Consumes: DTO z `@/contexts/bc_design/schemas`; trasy z Task 5.
- Produces: `pasteImage.ts`: `imageFromClipboard(data: DataTransfer | null): File | null` (pierwszy element `kind === "file"` z `type` zaczynającym się od `image/`; inaczej `null`); `imageFromDrop(data: DataTransfer | null): File | null` (to samo dla przeciągniętego pliku).

- [ ] **Step 1: Failing tests**: `imageFromClipboard(null)` → `null`; schowek z samym tekstem → `null` (formularz pokazuje „W schowku nie ma obrazu”); schowek z PNG → ten plik; `Shelf` (fetch zamockowany): pasek pokazuje „All elements” + 11 kategorii, klik w kategorię woła `/api/entries?category=…`; pusta kategoria pokazuje „nic tu jeszcze nie ma”; `skipped: 2` pokazuje „pominięto 2”; wpis z `hasCode: false` ma znaczek „brak kodu”; klik „Kopiuj dla Claude” wywołuje `navigator.clipboard.writeText` z `copyText`; formularz bez wklejonego obrazu ma wyłączony przycisk „Dodaj”.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Zaimplementuj komponenty (React, Tailwind). Przed stylowaniem użyj skilla `impeccable` (`shape`) na kierunek (jawny font i jedna paczka ikon: `lucide-react`; po zbudowaniu UI `impeccable detect`/audit, zob. `claude-design-fonty-ikony-svg.md`, AGENT-5) wyglądu wzorowany na „RUBRIC Elements” z filmu (lewy pasek, siatka kafli, wyszukiwanie); wynik zapisz w krótkim `DESIGN.md` w repo. Formularz „Dodaj wpis”: obszar wklejania (`onPaste`) i przeciągania, pola: tytuł (domyślnie z nazwy pliku bez rozszerzenia), kategoria (lista), `source` (wymagane), tagi (po przecinku), notatka, prompt, kod, instalacja. Błędy serwera pokazywane tekstem z `{error}`. SVG i wszystkie obrazy tylko w `<img src={previewUrl}>`; żadnego `dangerouslySetInnerHTML`.
- [ ] **Step 4:** PASS, `tsc`, `lint`, `npm run build` (przez `cursor`).
- [ ] **Step 4b (DOWODY-6):** uruchom aplikację na tymczasowym vaulcie (`NEXUS_VAULT_PATH=<temp> npm run dev`), przez Playwright lub przeglądarkę: wklej obraz, dodaj wpis, zobaczy go w siatce, kliknij „Kopiuj dla Claude”; zapisz, co zobaczyłeś. Zatrzymaj tylko własny proces.
- [ ] **Step 5: Commit** `feat(design): siatka, podgląd i dodawanie wpisu`.

### Task 8: Spięcie z NEXUS i dokumentacja

**Files:**

- Create (DesignOS): `CLAUDE.md` (tylko drogowskaz do karty `../NEXUS/Vault/Projects/design-os/index.md` i zasady pracy agenta wg Kodeksu: zapisy tylko do `Vault/Design/`, test architektury osobnym commitem, TDD, ZAPIS-1, DOWODY; fakty jak port są wyłącznie w karcie), `README.md` (jedna strona: uruchomienie, `NEXUS_VAULT_PATH`).
- Create (NEXUS): `Vault/Projects/design-os/` z szablonu `../NEXUS/docs/_template/` (`index.md`, `tasks.md`, `bugs.md`, hub `design-os.md` z podmienionym `ID`; `state.md` powstaje przez Save State; wg `../NEXUS/docs/jak-dodac-projekt.md`); karta: po co, stack, komendy, port, pułapki.
- Modify (NEXUS): `Vault/Projects/_registry.yaml` (wpis `id: design-os`, `name: Design OS`, `status: active`, `priority: medium`, `folder: Projects/design-os/`, `local_path: ~/projects/Brain_7224/DesignOS`, `owner: personal`, `deploy: http://127.0.0.1:3102`), wiersz w `Vault/dashboard.md`, wpis w `Vault/tech-stack-wspolny.md`, prefiks bugów w `../NEXUS/CLAUDE.md` (wg `jak-dodac-projekt.md`); na końcu `python3 ../NEXUS/tools/nexus_check.py` bez ERR, `.gitignore` (linia `/Vault/Design/assets/` z komentarzem: obrazy Design OS poza gitem, kopia ręczna).
- Modify (Monolith): `docs/nexus-vault-formaty-yaml.md` (sekcja „Vault/Design/”: struktura, pola wpisu, sekcje, przykład).

- [ ] **Step 1:** Przeczytaj `../NEXUS/CLAUDE.md` i `../NEXUS/docs/jak-dodac-projekt.md` (formaty kart, `state.md`, `tasks.md`) i zastosuj je; wpisy w NEXUS idą od razu commit + push (reguła NEXUS; timer może być szybszy).
- [ ] **Step 2:** Dopisz `.gitignore` NEXUS **dopiero teraz**; sprawdź: `git -C ~/projects/Brain_7224/NEXUS check-ignore -v Vault/Design/assets/x.png` wskazuje nową regułę, a `Vault/Design/entries/x.md` nie jest ignorowany.
- [ ] **Step 3:** Smoke na tymczasowym vaulcie (nie na prawdziwym): `NEXUS_VAULT_PATH=$(mktemp -d)/Vault npm run build && npm start`, `curl -s http://127.0.0.1:3102/api/categories`, `curl -s -X POST` bez nagłówka `X-Nexus-Client` → 403, `curl -s -H 'Host: evil.com' …` → 403. Zatrzymaj tylko własny proces (po PID, bez `pkill`).
- [ ] **Step 4:** Zapisz stan w `tasks.md` DesignOS/NEXUS (etap B zostaje jako następny).
- [ ] **Step 5: Commit** w DesignOS `docs(design): CLAUDE.md i README`; w Monolith `docs: format Vault/Design w nexus-vault-formaty-yaml.md` (na prośbę użytkownika push i PR).

## Wykonanie inline z pomocnikami

- Ja (Claude): kod, TDD, commity. `cursor` (`--role task`, `--tier light`): `npx vitest run`, `npx tsc --noEmit`, `npm run lint`, `npm run build` w `~/projects/Brain_7224/DesignOS` (podawać ścieżki bezwzględne; sesja pomocnika startuje w Monolith) i zwięzły raport. `agy` (`--role review`): review diffa po Task 3, 5 i 7.
- Przed każdym zleceniem wczytaj skill `pomocnicy-hc`. Brak żywej sesji pomocnika: poproś użytkownika o `open-agent <rola>` i czekaj.
- Po `--role task` sprawdź `git diff` i testy sam. Na końcu sprawdź, czy żaden pomocnik nie czeka na zgodę.

## Self-review

- Pokrycie spec: kategorie i seed (T2), wpis i walidacja (T2–3), 5 dróg dodawania (T3, T7: zrzut, paczka, strona, `repo:`, sam zrzut), siatka/podgląd/formularz/wyszukiwanie/kolumny (T7), „Kopiuj dla Claude” z ścieżką bezwzględną (T3), trasy (T5), obrazy 5 MB i SVG (T4–5), guard i 127.0.0.1:3102 (T1, T8), `.gitignore` i rejestr (T8), brak modelu (T6).
- Świadomie pominięte (zgodnie ze spec): edycja i usuwanie wpisu, więc „nieznane klucze przeżywają zapis” nie ma ścieżki do testu; zapis tworzy nowy plik i nie nadpisuje istniejącego (`wx`).
- Decyzje własne planu: jeden kontekst `bc_design`, `source` wymagane także w formularzu, `image.ts` jako dodatkowy plik kontekstu, UI bez i18n.

## Zmiany po review pomocników (2026-12-02)

Zastosowane: szkielet jak Monolith (husky, prettier, setup testów, pełne zależności lint, `AGENTS.md`, `.claude/settings.json`), warstwy (services bez `lib/vault`, obrazy w `lib/image/`), reguły R3–R6 w teście architektury, DOWODY-2/6, TDD-5, rejestr i karta wg `jak-dodac-projekt.md`, font i ikony. Odrzucone świadomie: test właściwości ASERCJE-10 (SHOULD, YAGNI), CSP dla całych stron (Next wymaga skryptów inline; CSP jest na SVG), „bez pusha do NEXUS” (zasada NEXUS: push od razu), kopiowanie `/verify` (pomocnicy pracują z Monolith).
