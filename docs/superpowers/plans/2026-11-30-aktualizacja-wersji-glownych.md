# Aktualizacja wersji głównych (Vitest, TypeScript, ESLint, Next) Implementation Plan

> **For agentic workers:** Implement this plan task-by-task with the `subagent-driven-development` or `executing-plans` skill. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Przejść na najnowsze wersje główne narzędzi i frameworka, tak żeby `npm audit` nie pokazywał ostrzeżeń, a aplikacja, testy, lint, build i ikona produkcyjna (3101) działały jak dziś.

**Architecture:** Cztery osobne PR-y, każdy od świeżego `origin/main`, każdy zielony sam w sobie i scalany przed rozpoczęciem następnego:
A) Vitest 3 → 5 (tylko testy), B) TypeScript 5.8 → 6.0, C) ESLint 8 → 9/10 z flat config i `eslint-config-next` 16 (bez `next lint`), D) Next 14 → 16 (`middleware.ts` → `proxy.ts`, Turbopack w buildzie, ikona prod).
Kolejność idzie od najmniejszego ryzyka dla aplikacji do największego; C przed D, bo Next 16 usuwa `next lint`.

**Tech Stack:** Next 16.4.x, React 19 (już jest), Vitest 5.1.x + `@vitest/coverage-v8` 5.1.x, TypeScript 6.0.x, ESLint 9.39.x lub 10.x, `eslint-config-next` 16.4.x, Node 22.23 (bez zmian).

---

## Stan wyjściowy (sprawdzony 2026-11-30)

| Pakiet                      | Zainstalowane | Najnowsze | Cel w tym planie                                  |
| --------------------------- | ------------- | --------- | ------------------------------------------------- |
| next, eslint-config-next    | 14.2.35       | 16.4.6    | 16.4.x (PR D, PR C)                               |
| vitest, @vitest/coverage-v8 | 3.2.4         | 5.1.2     | 5.1.x (PR A)                                      |
| typescript                  | 5.8.3         | 7.0.2     | **6.0.x** (PR B)                                  |
| eslint                      | 8.57.1        | 10.16.0   | 10.x, a gdy wtyczki go nie przyjmą: 9.39.x (PR C) |
| @types/node                 | 22.19.11      | 26.6.11   | zostaje 22.x (zgodnie z Node 22 w WSL)            |
| react, react-dom            | 19            | 19        | bez zmian                                         |

Fakty, które zawężają zakres:

- `params` w routerach już są `Promise` i `await ctx.params` (np. `contexts/bc_tasks/router.ts:15`); stron z `params` w `app/**/page.tsx` nie ma. Async `params` z Next 15 nie wymaga więc przeróbek.
- `cookies()` / `headers()` z `next/headers` nie są używane nigdzie.
- Trasy API mają `export const dynamic = "force-dynamic"` (pilnuje `tests/unit/api-routes-dynamic.static.test.ts`), więc zmiana domyślnego cache'owania w Next 15 nas nie dotyka.
- `next.config.mjs` nie ma własnej konfiguracji webpacka, więc Turbopack jako domyślny bundler buildu nie ma czego tłumaczyć.
- `vitest.config.ts` ma blok `coverage` **poza** `test` (dziś ignorowany przez Vitest). Przy PR A przenosimy go do `test.coverage`.
- **TypeScript 7 poza zakresem:** `typescript-eslint` 8.74 przyjmuje `typescript >=4.8.4 <6.1.0`. Do TS 7 wracamy, gdy typescript-eslint go obsłuży (wpis do `tasks.md` projektu).
- `ts-prune` (ostatnie wydanie 2022) używa API kompilatora TS; po PR B sprawdzić, czy `npm run prune` działa. Jeśli nie, zgłosić użytkownikowi (nie usuwać samemu).
- `middleware.ts` to strażnik żądań (`lib/http/localGuard.ts`); w Next 16 nazwa `middleware` jest przestarzała na rzecz `proxy.ts`. Zmiana dotyczy bezpieczeństwa, więc robię ją sam, bez delegowania. Odwołują się do niego `tests/unit/middleware.test.ts` i `tests/unit/architecture.static.test.ts:431,446`.
- Ikona prod rozpoznaje własny serwer po `cmdline` zaczynającym się od `next-server` (`scripts/prod/lib.sh:86-92`). Po Next 16 trzeba sprawdzić, czy tytuł procesu się nie zmienił.

## Zasady wykonania (dla każdego PR)

- Gałąź od świeżego `origin/main`: `git fetch origin main && git switch -c <gałąź> origin/main`. Przed startem PR sprawdzić, że poprzedni jest scalony (`gh pr view <nr> --json state`).
- Przed zmianą wersji przeczytać oficjalny przewodnik migracji (agent `web-fetch`, streszczenie listy zmian łamiących, które mogą dotyczyć tego repo). Stąd biorą się konkretne poprawki; plan wskazuje, gdzie ich szukać, nie zgaduje ich treści.
- `npm install <pakiet>@<wersja>` bez `--force`. Repo ma `legacy-peer-deps=true` w `.npmrc`, więc npm **nie** zgłasza konfliktów peerów i **nie** dociąga peerów: po instalacji sprawdzić `npm view <pakiet>@<wersja> peerDependencies` i dodać brakujące jawnie (Vitest 5 → `vite`), a niezgodny zakres peera traktować jak konflikt (zatrzymanie i decyzja). Instalacja i sieć wymagają kliknięcia użytkownika.
- Sprawdzenia (`npx tsc --noEmit`, `npx vitest run`, `npm run lint`, `npm run build`) zlecam `cursor` przez `scripts/ask-helper.sh --tier light` (skill `pomocnicy-hc` wczytany przed pierwszym zleceniem) z prośbą „przeszło albo lista `plik:linia + przyczyna`".
- Masowe mechaniczne poprawki (np. ten sam wzorzec w wielu testach) → `cursor --role task`, potem `git diff --stat` i ponowne testy. Zmiany w `proxy.ts`, `lib/http/`, skryptach prod i konfiguracjach robię sam.
- Review całego diffa PR → `agy` (`--role review`), przed pushem.
- Zmiany `tests/unit/architecture.static.test.ts` zawsze osobnym commitem. Pękający test naprawia się kodem; wyjątek: test sprawdza sam mechanizm frameworka, który się zmienił (np. nagłówek `x-middleware-next`), wtedy poprawka testu w osobnym commicie z uzasadnieniem w treści.
- Commit i push dopiero po zielonych sprawdzeniach; push i PR za zgodą użytkownika.

---

### Task 1 (PR A): Vitest 3 → 5

**Files:**

- Modify: `package.json`, `package-lock.json`
- Modify: `vitest.config.ts`
- Możliwe: `tests/setup.ts`, pojedyncze testy wskazane przez wyniki

- [ ] **Step 1: Gałąź i przewodniki**

```bash
git fetch origin main && git switch -c chore/vitest-5 origin/main
```

`web-fetch`: https://vitest.dev/guide/migration.html (sekcje Vitest 4 i Vitest 5). Prośba: lista zmian dotyczących `vi.fn`/`vi.spyOn`/`mockReset`/`restoreAllMocks`, `clearMocks`/`resetMocks` w configu, fake timerów, `coverage` (opcje usunięte, np. `all`), środowiska `jsdom`, `testTimeout`, `exclude`, `poolOptions`.

- [ ] **Step 2: Pomiar bazowy na Vitest 3** (cursor): `npx vitest run` → zapisać liczbę plików/testów i czas (punkt odniesienia, ok. 351 plików testów).

- [ ] **Step 3: Podbicie**

```bash
npm install -D vitest@^5.1.2 @vitest/coverage-v8@^5.1.2 vite@^8.4.0
```

Expected: `npm ls vite` pokazuje 8.x (peer Vitest 5). `@vitest/eslint-plugin` zostaje (peer `vitest: *`).

- [ ] **Step 4: Konfiguracja** — przenieść `coverage` do `test` i usunąć opcje, których przewodnik każe się pozbyć:

```ts
// vitest.config.ts (fragment test)
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    clearMocks: true,
    resetMocks: true,
    passWithNoTests: true,
    // Pełny zestaw (270+ plików jsdom) spowalnia pojedyncze testy kilkukrotnie
    // (CalendarView: 0,8 s osobno, 3,5 s w całości), więc domyślne 5 s bywa za mało.
    testTimeout: 15_000,
    exclude: ["**/node_modules/**", "**/dist/**", "**/tests/e2e/**", "**/.worktrees/**"],
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts", "contexts/**/*.ts"],
      reportsDirectory: "./coverage",
      thresholds: {
        "lib/**/*.ts": { statements: 55, lines: 55, functions: 45, branches: 40 },
      },
    },
  },
```

Jeśli przewodnik mówi, że `resetMocks: true` w nowej wersji przywraca inne zachowanie niż w 3.x (np. resetuje implementacje `vi.fn(impl)` do `undefined` albo nie), dobrać opcję tak, by zachowanie zostało jak w 3.x, i opisać to w commicie.

- [ ] **Step 5: Pełny zestaw** (cursor): `npx vitest run`. Expected: tyle samo testów co w Step 2, wszystkie zielone. Czerwone: pogrupować po przyczynie; wzorzec powtarzalny → `cursor --role task` z dokładną regułą zamiany; pojedyncze → sam.

- [ ] **Step 6: Pokrycie i reszta** (cursor): `npx vitest run --coverage`, `npx tsc --noEmit`, `npm run lint`. Expected: progi `lib/**` spełnione (jeśli pokrycie liczone jest teraz inaczej i próg pęka, nie obniżać progu bez zgody użytkownika: zgłosić liczby).

- [ ] **Step 7: Audit i commit**

```bash
npm audit   # ostrzeżenia z vitest/vite/esbuild mają zniknąć
git add package.json package-lock.json vitest.config.ts tests/
git commit -m "chore(deps): Vitest 5 i coverage-v8 5; coverage w bloku test"
```

- [ ] **Step 8: Review agy, PR** (za zgodą), merge przez użytkownika.

---

### Task 2 (PR B): TypeScript 5.8 → 6.0

**Files:**

- Modify: `package.json`, `package-lock.json`, `tsconfig.json`
- Możliwe: pliki wskazane przez `tsc`

- [ ] **Step 1: Gałąź i przewodnik**

```bash
git fetch origin main && git switch -c chore/typescript-6 origin/main
```

`web-fetch`: ogłoszenie TypeScript 6.0 na devblogs.microsoft.com/typescript (sekcje „Breaking changes" i „Deprecations"). Prośba: które zmiany domyślnych opcji (`types`, `strict`, `rootDir`, `module`, `target`) i które przestarzałe opcje dotyczą tego `tsconfig.json` (podać jego treść w prompcie).

- [ ] **Step 2: Podbicie**

```bash
npm install -D typescript@~6.0.3
```

- [ ] **Step 3: `tsconfig.json`** — zachować dzisiejsze zachowanie jawnie zamiast polegać na nowych domyślnych. Na pewno zostaje `"strict": false`. Jeśli TS 6 zmienia domyślne `types` na `[]`, dodać `"types": ["node", "@testing-library/jest-dom"]` (sprawdzić w `tests/setup.ts`, które typy globalne są potrzebne) i potwierdzić `tsc`.

- [ ] **Step 4: Sprawdzenia** (cursor): `npx tsc --noEmit`, `npx vitest run`, `npm run lint`, `npm run build`. Expected: zielone. `npm run prune` uruchomić samemu; jeśli `ts-prune` pada na TS 6, zgłosić użytkownikowi z treścią błędu.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json tsconfig.json
git commit -m "chore(deps): TypeScript 6.0 z jawnymi opcjami tsconfig"
```

- [ ] **Step 6: Wpis o TS 7** do `tasks.md` projektu Monolith w NEXUS (TS 7 czeka na `typescript-eslint` z obsługą `>=7`); NEXUS commit + push od razu.

- [ ] **Step 7: Review agy, PR, merge przez użytkownika.**

---

### Task 3 (PR C): ESLint flat config i `eslint-config-next` 16

**Files:**

- Create: `eslint.config.mjs`
- Delete: `.eslintrc.json`
- Modify: `package.json` (skrypt `lint`, zależności), `package-lock.json`
- Możliwe: pliki z nowymi naruszeniami

- [ ] **Step 1: Gałąź i przewodnik**

```bash
git fetch origin main && git switch -c chore/eslint-flat origin/main
```

`web-fetch`: https://nextjs.org/docs/app/api-reference/config/eslint (konfiguracja flat dla `eslint-config-next` 16 i zastąpienie `next lint`) oraz https://eslint.org/docs/latest/use/migrate-to-9.0.0.

- [ ] **Step 2: Linia bazowa** (cursor): `npm run lint` na Next 14 → „przeszło" (punkt odniesienia).

- [ ] **Step 3: Podbicie.** Najpierw ESLint 10:

```bash
npm install -D eslint@^10 eslint-config-next@^16.4.6 typescript-eslint@^8.74.0
```

Jeśli `ERESOLVE` przez `eslint-plugin-react` / `eslint-plugin-import` / `eslint-plugin-jsx-a11y` (zależności `eslint-config-next`), to zamiast tego `eslint@^9.39.5` i zapisać w opisie PR, która wtyczka blokuje 10.

- [ ] **Step 4: `eslint.config.mjs`** — przeniesienie 1:1 reguł z `.eslintrc.json` (kształt według przewodnika Next z Step 1; poniżej kształt docelowy):

```js
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";
import vitest from "@vitest/eslint-plugin";

export default [
  {
    ignores: [
      ".next/**",
      ".next-*/**",
      "node_modules/**",
      "coverage/**",
      ".worktrees/**",
      "next-env.d.ts",
    ],
  },
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          "ts-ignore": true,
          "ts-nocheck": true,
          "ts-check": false,
          "ts-expect-error": "allow-with-description",
          minimumDescriptionLength: 10,
        },
      ],
    },
  },
  {
    files: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    plugins: { "@vitest": vitest },
    rules: {
      "@vitest/no-focused-tests": "error",
      "@vitest/no-disabled-tests": "error",
      "@vitest/no-commented-out-tests": "error",
      "@vitest/valid-expect": ["error", { alwaysAwait: true, maxArgs: 2 }],
      "@vitest/no-conditional-expect": "error",
    },
  },
  prettier,
];
```

Uwaga: dziś `extends` nie zawiera `next/typescript`, więc reguły typescript-eslint działały tylko te dwie jawne. Jeśli `nextTs` włączy dużo nowych reguł, to **nie** poprawiać repo pod nie w tym PR: usunąć `...nextTs`, zostawić parser TS (z `nextVitals`) i dwie reguły jawne, by zachowanie było jak dziś.

- [ ] **Step 5: Skrypty** w `package.json`:

```json
"lint": "eslint app lib src tests contexts middleware.ts",
"lint:tests": "eslint tests/",
```

(`next lint --dir …` lintował tylko te katalogi; `middleware.ts` dopisany, bo leży w korzeniu.) Sprawdzić, czy `scripts/approve-check.py` i `scripts/ask-helper.sh` nadal pasują do `npm run lint` (polecenie się nie zmienia, tylko jego treść).

- [ ] **Step 6: Usunięcie starego configu i sprawdzenia**

```bash
git rm .eslintrc.json
```

cursor: `npm run lint`, `npx tsc --noEmit`, `npx vitest run` (`tests/unit` mogą sprawdzać pliki konfiguracyjne). Nowe naruszenia z `eslint-plugin-react-hooks` 7.1 (React Compiler: `set-state-in-effect`, `refs` itd.): jeśli jest ich dużo, wyłączyć te reguły w configu z komentarzem „osobne zadanie" i dopisać zadanie do `tasks.md`; nie przerabiać komponentów w PR zależności.

- [ ] **Step 7: Commit, review agy, PR, merge przez użytkownika.**

```bash
git add eslint.config.mjs package.json package-lock.json
git commit -m "chore(lint): ESLint flat config, eslint-config-next 16, lint bez next lint"
```

---

### Task 4 (PR D): Next 14 → 16

**Files:**

- Modify: `package.json`, `package-lock.json`, `next.config.mjs` (jeśli przewodnik wymaga), `next-env.d.ts`, `tsconfig.json` (Next sam poprawia `jsx` i `include`)
- Rename: `middleware.ts` → `proxy.ts` (funkcja `middleware` → `proxy`)
- Modify: `tests/unit/middleware.test.ts` → `tests/unit/proxy.test.ts`
- Modify (osobny commit): `tests/unit/architecture.static.test.ts:431,446`
- Modify: `package.json` skrypt `lint` (`middleware.ts` → `proxy.ts`)
- Możliwe: `scripts/prod/lib.sh:86-92`, komponenty z `next/image` (2 pliki)

- [ ] **Step 1: Gałąź i przewodniki**

```bash
git fetch origin main && git switch -c chore/next-16 origin/main
```

`web-fetch`: https://nextjs.org/docs/app/guides/upgrading/version-15 i https://nextjs.org/docs/app/guides/upgrading/version-16. Prośba: zmiany łamiące dotyczące route handlers, `middleware`/`proxy` (runtime Node vs Edge, `config.matcher`, nagłówek `x-middleware-next`), `next/image` (domyślne `qualities`, `localPatterns`, `minimumCacheTTL`), `next/dynamic`, Turbopack w `next build`/`next dev`, `distDir`, `next-env.d.ts`, `async headers()` w configu, minimalne wersje Node/TS.

- [ ] **Step 2: Podbicie**

```bash
npm install next@^16.4.6 eslint-config-next@^16.4.6
```

(Codemod `npx @next/codemod@latest upgrade` pobiera paczkę z sieci: tylko gdy przewodnik wskaże zmianę, której nie da się zrobić ręcznie, i za zgodą użytkownika. Dziś znane miejsca, czyli async `params`, są już przerobione.)

- [ ] **Step 3: Test architektury pod `proxy.ts`** (osobny commit, przed kodem): w `tests/unit/architecture.static.test.ts` zamienić

```ts
const SCAN = ["app", "contexts", "lib", "src"]; // + plik proxy.ts (dawniej middleware.ts)
...
  if (fs.existsSync(path.join(ROOT, "proxy.ts"))) files.push("proxy.ts");
```

oraz dopisać przypadek, że `proxy.ts` istnieje (żeby zmiana nazwy nie wyłączyła cicho skanowania):

```ts
it("skanuje plik proxy.ts w korzeniu", () => {
  expect(fs.existsSync(path.join(ROOT, "proxy.ts"))).toBe(true);
});
```

Uruchomić: `npx vitest run tests/unit/architecture.static.test.ts` → FAIL („skanuje plik proxy.ts", bo pliku jeszcze nie ma).

```bash
git add tests/unit/architecture.static.test.ts
git commit -m "test(architektura): skanuj proxy.ts zamiast middleware.ts (Next 16)"
```

- [ ] **Step 4: `proxy.ts`** (sam, bez delegowania):

```bash
git mv middleware.ts proxy.ts
git mv tests/unit/middleware.test.ts tests/unit/proxy.test.ts
```

```ts
// proxy.ts
import { NextResponse, type NextRequest } from "next/server";
import { checkRequest } from "@/lib/http/localGuard";

export function proxy(request: NextRequest) {
  const result = checkRequest({
    method: request.method,
    host: request.headers.get("host"),
    origin: request.headers.get("origin"),
    secFetchSite: request.headers.get("sec-fetch-site"),
    clientHeader: request.headers.get("x-nexus-client"),
  });
  if (result.ok === true) return NextResponse.next();
  const error =
    result.reason === "host" ? "Niedozwolony host" : "Niedozwolone żądanie spoza aplikacji";
  return NextResponse.json({ error }, { status: result.status });
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
```

W `tests/unit/proxy.test.ts`: import `{ config, proxy } from "@/proxy"`, `describe("proxy", …)`, wywołania `proxy(...)`. Asercje bez zmian (te same hosty, metody i kody 403/400). Jeśli przewodnik mówi, że `NextResponse.next()` nie ustawia już `x-middleware-next`, pomocnik `passes` zmienić na sprawdzenie, że odpowiedź nie ma statusu błędu i nie jest JSON-em z `error`; osobny commit z uzasadnieniem.

Run: `npx vitest run tests/unit/proxy.test.ts tests/unit/architecture.static.test.ts` → PASS.

- [ ] **Step 5: `package.json`** — w skrypcie `lint` zamienić `middleware.ts` na `proxy.ts`.

- [ ] **Step 6: Pozostałe zmiany z przewodnika**: `next/image` (2 pliki z `grep -rl "next/image" src app`), `next.config.mjs`, inne wskazane w Step 1. Każda zmiana z jednym zdaniem uzasadnienia w commicie.

- [ ] **Step 7: Sprawdzenia** (cursor): `npx tsc --noEmit`, `npx vitest run`, `npm run lint`, `npm run build`. Expected: zielone; `npm run build` kończy się listą tras bez błędów. Ostrzeżenie o przestarzałym `middleware` nie może się pojawić.

- [ ] **Step 8: Strażnik żądań na żywym serwerze** (sam, na buildzie z Step 7, port 3102, żeby nie ruszać 3100 i 3101):

```bash
npx next start -H 127.0.0.1 -p 3102 &   # zatrzymać po sprawdzeniu przez kill <pid> tego jednego procesu
curl -s -o /dev/null -w "%{http_code}\n" -H "Host: evil.com" http://127.0.0.1:3102/api/tasks          # 403 (albo kod z localGuard)
curl -s -o /dev/null -w "%{http_code}\n" -X POST -H "Origin: http://evil.com" http://127.0.0.1:3102/api/inbox   # kod odmowy
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3102/api/tasks                               # 200
tr '\0' ' ' < /proc/<pid next-server>/cmdline   # ma zaczynać się od "next-server"
```

Uwaga: `npm start` używa `.next`, a próbny serwer czyta vault z `.env`; tylko GET-y i odrzucane POST-y, żadnego zapisu do prawdziwego vaulta (ZAPIS-1). Jeśli tytuł procesu nie zaczyna się od `next-server`, poprawić `prod_is_own_server` w `scripts/prod/lib.sh` (sam) i jego test, jeśli istnieje.

- [ ] **Step 9: E2E i przeglądarka**: cursor `npx playwright test` (podsumowanie); potem skill `run` na dev 3100 tylko jeśli użytkownik zgodzi się na restart swojego dev (nie ubijam jego procesów): przejrzeć karty Kokpit, Zadania, Kalendarz, Notatki (tiptap), Mapa (three), Tablica.

- [ ] **Step 10: Commit, `npm audit`** → Expected: 0 ostrzeżeń (albo lista pozostałych z przyczyną). Review agy całego diffa, PR (za zgodą), w opisie PR plan sprawdzenia ikony.

```bash
git add -A package.json package-lock.json proxy.ts tests/unit/proxy.test.ts next-env.d.ts tsconfig.json next.config.mjs
git commit -m "chore(deps): Next 16, proxy.ts zamiast middleware.ts"
```

- [ ] **Step 11: Po merge'u przez użytkownika — ikona prod**: użytkownik klika ikonę „Monolith"; sprawdzam log startu (`npm ci`, build Turbopack do `.next-<hash>`, start na 3101, zatrzymanie starego serwera 14.x). Jeśli coś pęka, poprawka osobnym PR.

---

## Poza zakresem

- TypeScript 7 (blokuje `typescript-eslint` `<6.1.0`), `@types/node` > 22 (Node w WSL to 22).
- Przerabianie komponentów pod nowe reguły React Compiler z `eslint-plugin-react-hooks` (osobne zadanie, jeśli wyjdą).
- Zmiana nasłuchu serwera poza `127.0.0.1`.
