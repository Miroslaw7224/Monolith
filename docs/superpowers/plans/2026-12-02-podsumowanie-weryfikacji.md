# Podsumowanie weryfikacji (`verify-summary.py`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Skrypt `scripts/verify-summary.py` uruchamia tsc, vitest, lint (i opcjonalnie build) i wypisuje krótkie, deterministyczne podsumowanie z kodami wyjścia.

**Architecture:** Jeden plik Python 3 (tylko stdlib). Funkcje: `parse_args`, `validate_paths`, `run_command` (podproces, log, timeout), po jednym parserze na narzędzie, `render` (sekcje i status). Testy w vitest wołają skrypt przez `spawnSync("python3", ["-I", ...])`, jak `approve-check.test.ts`; prawdziwych narzędzi nie uruchamiają: do `PATH` dostają katalog z fałszywymi `npx` i `npm` (skrypty bash zwracające próbki).

**Tech Stack:** Python 3 stdlib, vitest 5.1.2, eslint 10.16, tsc 6.0.3.

**Spec:** `docs/superpowers/specs/2026-12-02-podsumowanie-weryfikacji-design.md`

## Global Constraints

- Tylko biblioteka standardowa Pythona; skrypt woła `python3 -I`.
- Zawsze uruchamia wszystkie trzy komendy (`npx tsc --noEmit --pretty false`, `npx vitest run [ścieżki] --reporter=json --outputFile=<katalog>/vitest.json`, `npx eslint app lib src tests contexts proxy.ts -f json -o <katalog>/lint.json`), także gdy pierwsza padnie; `npm run build` tylko z `--build`.
- Limit czasu domyślnie 600 s, `--limit` 20, `--tail` 40; zła wartość (nienumeryczna lub ≤ 0) → kod 2.
- Katalog logów: `tempfile.mkdtemp(prefix="verify-summary-")`, tryb 0700; pierwsza linia każdego logu to pełne argv.
- Kod wyjścia komendy zawsze z procesu, nigdy z parsowania. Skrypt: 0 tylko przy `PRZESZŁO`, 1 porażka/timeout/parsowanie, 2 błędne argumenty.
- Literały wyniku: `PRZESZŁO`, `NIE PRZESZŁO: <nazwy>`, `PARSOWANIE NIE POWIODŁO SIĘ`, `exit: timeout`, `i N więcej, zob. log`, `nie uruchomiono: …`.
- Zmiana `approve-check.py`, `/verify` i Kodeksu jest poza tym planem (osobny krok, wymaga zgody użytkownika).
- Kodeks: testy i próbne zapisy nie dotykają prawdziwego vaulta (skrypt w ogóle go nie dotyka).

## Review Focus

- Argument `--limit` bez wartości (ostatni w wierszu) → kod 2, nie wyjątek Pythona.
- Dwie ścieżki testów, z czego jedna zła → kod 2, żadna komenda nie startuje.
- Polskie znaki i spacje w komunikacie błędu tsc/vitest nie psują wyjścia (kodowanie UTF-8 stdout i logów).
- Suite padnięty na imporcie lub składni (exit 1, `numFailedTests: 0`, brak `assertionResults`) → pokazuje pierwszą linię `testResults[].message` zamiast `nie przeszło: 0` bez powodu.
- Proces zabity przez timeout zostawia dziecko (npx → node): zabijać całą grupę procesów.

## Pliki

- Create: `scripts/verify-summary.py` (całość logiki).
- Create: `tests/unit/scripts/verify-summary/helpers.ts` (fałszywe `npx`/`npm`, `run(args, env)`).
- Create: `tests/unit/scripts/verify-summary/{args,runner,tsc,vitest,lint,summary}.test.ts`.
- Create: `tests/unit/scripts/verify-summary/fixtures/` (próbki wyjść narzędzi, z Task 1).
- Modify: `tests/unit/scripts/scripts-executable.test.ts` (dopisać `scripts/verify-summary.py` do `EXECUTABLE`).

---

### Task 1: Próbki prawdziwych formatów i szkielet testowy

**Files:**

- Create: `tests/unit/scripts/verify-summary/fixtures/{vitest-pass,vitest-fail,vitest-suite-fail,lint-warn,lint-err}.json`, `fixtures/tsc-err.txt`
- Create: `tests/unit/scripts/verify-summary/helpers.ts`

**Interfaces:**

- Produces: `helpers.ts` eksportuje `runSummary(args: string[], fake: FakeSpec): { status: number | null; stdout: string; stderr: string }` oraz `type FakeSpec = Partial<Record<"tsc" | "vitest" | "eslint" | "build", { exit?: number; stdout?: string; stderr?: string; json?: string; sleep?: number }>>`.

- [ ] **Step 1: Zdobyć prawdziwe próbki.** W katalogu tymczasowym z `mkdtemp` uruchom prawdziwe narzędzia: `npx vitest run tests/unit/scripts/scripts-executable.test.ts --reporter=json --outputFile=<tmp>/v.json`; `npx eslint app lib src tests contexts proxy.ts -f json -o <tmp>/l.json`. Dla porażek użyj jednorazowych plików w repo (bez kopiowania `node_modules`): test z `expect(1).toBe(2)`, test z importem nieistniejącego modułu (próbka suite-fail), plik `.ts` z `const x: number = "a"` i plik z błędem lint. Zapisz JSON, skasuj pliki, potwierdź `git status` czysty. Sprawdź, czy `location` jest w JSON vitest; jeśli nie, wybierz i zapisz w planie: flaga `--includeTaskLocation` (sprawdź, że CLI ją przyjmuje) albo linia ze stosu `failureMessages` pasująca do pliku testu. Nie dopisuj `location` ręcznie do próbek. Zapisz do `fixtures/` skrócone (po 2–3 wpisy) wersje tak, by zachować prawdziwą strukturę kluczy (`testResults[].assertionResults[].{status,failureMessages,ancestorTitles,title,location}`, `numTotalTests`, `numFailedTests`; lint: `[{filePath,messages[{line,ruleId,severity,message}],errorCount,warningCount}]`). Wynik tsc: prawdziwy wiersz `src/a.ts(12,5): error TS2322: ...` z `npx tsc --noEmit --pretty false`.
- [ ] **Step 2: Napisać `helpers.ts`.** `runSummary` tworzy własny `mkdtemp` na każde wywołanie (testy działają równolegle), a w nim `bin/` i dane z `FakeSpec`; env dostaje `TMPDIR=<ten katalog>` (logi `verify-summary-*` lądują tam i da się sprawdzić, że nie powstały), a `spawnSync` ma `timeout: 10000`. W nim `bin/` z wykonywalnymi skryptami bash `npx` i `npm`. Fałszywy `npx` rozpoznaje narzędzie po `$1` (`tsc`, `vitest`, `eslint`), wypisuje `stdout`/`stderr` z `FakeSpec`, dla vitest/eslint kopiuje `json` do wartości po `--outputFile`/`-o`, śpi `sleep` s, kończy `exit`. `npm run build` obsługuje `npm`. Skrypt wołany jako `spawnSync("python3", ["-I", SCRIPT, ...args], { env: { ...process.env, PATH: bin + ":" + process.env.PATH }, cwd: process.cwd() })`.
- [ ] **Step 3: Sprawdzić, że próbki są poprawnym JSON.** `python3 -c "import json,sys; [json.load(open(f)) for f in sys.argv[1:]]" fixtures/*.json` → exit 0.
- [ ] **Step 4: Commit** `test(verify-summary): próbki formatów i fałszywe narzędzia`.

---

### Task 2: Argumenty i walidacja ścieżek

**Files:**

- Create: `scripts/verify-summary.py` (szkielet z `main()`), `tests/unit/scripts/verify-summary/args.test.ts`

**Interfaces:**

- Produces: `parse_args(argv: list[str]) -> Options` z polami `build: bool`, `limit: int`, `tail: int`, `timeout: int`, `paths: list[str]`; błąd → `SystemExit(2)` z komunikatem na stderr. `validate_paths(paths: list[str], repo: Path) -> None` (też `SystemExit(2)`). `TOKEN` skopiowany z `scripts/approve-check.py:39`.

- [ ] **Step 1: Test `args.test.ts`** (`it.each`, każdy przypadek: `status === 2`, na stdout nic, żadnego logu z `verify-summary-`): `["../x"]`, `["-flaga"]`, `["/abs/x.ts"]`, `["~/x"]`, `["a\\b.ts"]`, `["nie-ma-takiego.test.ts"]`, `["--timeout","abc"]`, `["--limit","0"]`, `["--limit"]`, `["--nieznana"]`, oraz `["tests/unit/scripts/scripts-executable.test.ts","nie-ma.ts"]` (jedna zła z dwóch). Fałszywy `npx` w tych testach zapisuje do pliku znacznik; asercja: w `TMPDIR` nie ma katalogu `verify-summary-*` (komendy nie wystartowały).
- [ ] **Step 2: Uruchomić** `npx vitest run tests/unit/scripts/verify-summary/args.test.ts` → FAIL (brak skryptu).
- [ ] **Step 3: Zaimplementować** `parse_args` (`argparse` z `allow_abbrev=False`, własny typ `positive_int`; domyślny błąd argparse to kod 2; `sys.stdout.reconfigure(encoding="utf-8")` na starcie, bo `-I` ignoruje `PYTHONUTF8`) i `validate_paths` (regex `TOKEN` całościowo, bez `..`/`~`/`\`, nieabsolutna, `Path(p).resolve()` pod repo i istnieje). Repo = `Path(__file__).resolve().parent.parent`.
- [ ] **Step 4: Uruchomić ten sam test** → PASS.
- [ ] **Step 5: Commit** `feat(verify-summary): argumenty i walidacja ścieżek`.

---

### Task 3: Runner komend, logi i timeout

**Files:**

- Modify: `scripts/verify-summary.py`
- Test: `tests/unit/scripts/verify-summary/runner.test.ts`

**Interfaces:**

- Consumes: `Options` z Task 2.
- Produces: `run_command(label: str, argv: list[str], logdir: Path, timeout: int) -> Result`, `Result = {label, argv, code: int | None, timed_out: bool, log: Path, tail_lines(n) -> list[str]}`. Log: pierwsza linia `argv` (`" ".join`), potem stdout i stderr. Podproces w osobnej grupie (`start_new_session=True`), stdin `DEVNULL`; po timeout `os.killpg(SIGKILL)`, częściowy log zostaje. Wyjście dekodowane `utf-8, errors="replace"`.

- [ ] **Step 1: Testy** (`FakeSpec` + wywołanie bez ścieżek; z pełnego wyniku wyciągnij linię `pełne logi i raporty: <katalog>/...`): (a) pierwsza linia `tsc.log` równa dokładnemu argv `npx tsc --noEmit --pretty false`, a katalog ma `statSync(...).mode & 0o777 === 0o700` (test 11); (b) fałszywy vitest `sleep: 30` przy `--timeout 1` → w wyniku `exit: timeout`, exit skryptu 1, `vitest.log` istnieje i zawiera początek wyjścia fałszywego procesu; po teście brak osieroconego `sleep` (`pgrep -f` po unikalnym znaczniku w argv → pusty); (c) fałszywy tsc `exit: 137`, stdout puste → exit skryptu 1 i w sekcji ogon logu; (d) polskie znaki `żółć` w stdout narzędzia trafiają do logu bez zmian.
- [ ] **Step 2: Uruchomić** → FAIL.
- [ ] **Step 3: Zaimplementować** `run_command` i `make_logdir()` (`mkdtemp`, `chmod 0o700`). Na tym etapie `main()` uruchamia trzy komendy i drukuje tylko linię ścieżki logów oraz status według kodów procesów.
- [ ] **Step 4: Uruchomić** → PASS.
- [ ] **Step 5: Commit** `feat(verify-summary): runner komend z logiem i timeoutem`.

---

### Task 4: Parser tsc

**Files:**

- Modify: `scripts/verify-summary.py`
- Test: `tests/unit/scripts/verify-summary/tsc.test.ts`

**Interfaces:**

- Produces: `parse_tsc(text: str) -> list[Problem] | None` (`None` = nie sparsowano), `Problem = (loc: str, text: str)`; regex `^(?P<f>.+?)\((?P<l>\d+),(?P<c>\d+)\): error (?P<code>TS\d+): (?P<m>.*)$`; `loc = f"{f}:{l}"`, `text = f"{code} {m}"`. Reguła: kod procesu ≠ 0 i zero dopasowań → `None`; kod 0 → pusta lista. Wspólny helper `render_problems(problems, limit) -> list[str]` ucina do `limit` i dodaje `i N więcej, zob. log`.

- [ ] **Step 1: Testy** z `tsc-err.txt`: (a) 3 błędy, exit 2 → sekcja `tsc` z `exit 2` i `błędów: 3` oraz trzema liniami `  src/a.ts:12  TS2322 …`; (b) wielolinijkowy komunikat → tylko pierwsza linia na liście; (c) dokładnie 20 błędów → 20 pozycji, brak „więcej”; 21 → 20 pozycji i dokładnie `  i 1 więcej, zob. log`; `--limit 2` przy 3 → `i 1 więcej`; (d) exit 1 i tekst bez dopasowań → `PARSOWANIE NIE POWIODŁO SIĘ` i dokładnie 40 ostatnich linii (`--tail 5` → 5); (e) exit 0 → `błędów: 0`, brak listy.
- [ ] **Step 2: Uruchomić** → FAIL.
- [ ] **Step 3: Zaimplementować** `parse_tsc`, `render_problems`, `render_section(label, result, summary_fragment, problems | None, opts)` (wcięcie dwóch spacji, etykieta szerokości 24 kolumn: `f"{label:<24}exit {code}   {fragment}"`).
- [ ] **Step 4: Uruchomić** → PASS.
- [ ] **Step 5: Commit** `feat(verify-summary): parser tsc`.

---

### Task 5: Parser vitest

**Files:**

- Modify: `scripts/verify-summary.py`
- Test: `tests/unit/scripts/verify-summary/vitest.test.ts`

**Interfaces:**

- Consumes: `render_problems`, `render_section` z Task 4.
- Produces: `parse_vitest(json_path: Path, repo: Path) -> tuple[int, int, list[Problem]] | None` (`total`, `failed`, problemy). `Problem.loc` = ścieżka względna (`Path(name).relative_to(repo)`) i `:linia` według wyboru z Task 1; `text` = `<ancestorTitles + title>: <pierwsza linia failureMessages[0]>`. Brak pliku, zły JSON lub brak kluczy → `None`.

- [ ] **Step 1: Testy:** (a) `vitest-pass.json` → `testów: N` zgodne z `numTotalTests`, `PRZESZŁO`; (b) `vitest-fail.json` z 2 nieudanymi → `testów: N, nie przeszło: 2` i dokładnie dwie linie `  tests/…:41  nazwa testu: …`, stack nie wycieka (jedna linia), exit skryptu 1; (c) JSON uszkodzony (`{`) przy exit 0 → `PARSOWANIE NIE POWIODŁO SIĘ`, 40 linii ogona logu, `NIE PRZESZŁO`; (d) brak pliku JSON → to samo; (e) `numTotalTests: 0` przy exit 0 (ścieżka `package.json`: istnieje, a fałszywy vitest zwraca 0 testów) → `NIE PRZESZŁO`, `testów: 0`; (f) dwie porażki naraz w tsc i vitest → linia `NIE PRZESZŁO: tsc, vitest` i lint nadal w wyniku (test 3).
- [ ] **Step 1b: Test suite-fail** (`vitest-suite-fail.json`, exit 1, `numFailedTests: 0`) → sekcja pokazuje `plik: <pierwsza linia message>`, `NIE PRZESZŁO: vitest`, nie `nie przeszło: 0` bez powodu.
- [ ] **Step 2: Uruchomić** → FAIL.
- [ ] **Step 3: Zaimplementować** `parse_vitest`; komenda vitest dostaje `--reporter=json` i `--outputFile=<logdir>/vitest.json` oraz podane ścieżki na końcu.
- [ ] **Step 4: Uruchomić** → PASS.
- [ ] **Step 5: Commit** `feat(verify-summary): parser vitest`.

---

### Task 6: Parser lint

**Files:**

- Modify: `scripts/verify-summary.py`
- Test: `tests/unit/scripts/verify-summary/lint.test.ts`

**Interfaces:**

- Produces: `parse_lint(json_path: Path, repo: Path) -> tuple[int, int, list[Problem]] | None` (`errors`, `warnings`, problemy tylko dla `severity == 2`). `loc = relatywna ścieżka:linia`, `text = f"{ruleId} {message}"` (pierwsza linia; `ruleId` może być `null`).

- [ ] **Step 1: Testy:** (a) `lint-warn.json`, exit 0 → `błędów: 0, ostrzeżeń: N`, brak listy, `PRZESZŁO`; (b) `lint-err.json`, exit 1 → pozycje `plik:linia`, `NIE PRZESZŁO: lint`; (c) uszkodzony JSON → jak w Task 5(c); (d) wpis z `ruleId: null` nie wywraca skryptu.
- [ ] **Step 2: Uruchomić** → FAIL.
- [ ] **Step 3: Zaimplementować** `parse_lint`; komenda `npx eslint app lib src tests contexts proxy.ts -f json -o <logdir>/lint.json`.
- [ ] **Step 4: Uruchomić** → PASS.
- [ ] **Step 5: Commit** `feat(verify-summary): parser lint`.

---

### Task 7: Build, linia „nie uruchomiono” i status końcowy

**Files:**

- Modify: `scripts/verify-summary.py`, `tests/unit/scripts/scripts-executable.test.ts`
- Test: `tests/unit/scripts/verify-summary/summary.test.ts`

**Interfaces:**

- Produces: `render(results, skipped: list[str], failed: list[str], logdir: Path) -> str`. Kolejność wyniku: sekcje (`tsc`, `vitest`, `lint`, ewentualnie `build`), linia `nie uruchomiono: a; b` (gdy niepusta), `PRZESZŁO` albo `NIE PRZESZŁO: <nazwy po przecinku>`, linia `pełne logi i raporty: <logdir>/{tsc,vitest,lint}.log, vitest.json, lint.json` (z `build.log` przy `--build`).

- [ ] **Step 1: Testy:** (a) wszystko exit 0, bez ścieżek → stdout dokładnie (po podstawieniu katalogu): trzy sekcje, `nie uruchomiono: build (brak --build)`, `PRZESZŁO`, linia logów; exit 0; (b) `--build`, fałszywy build exit 1 z 50 liniami → sekcja `build` ma dokładnie 40 ostatnich linii, bez `PARSOWANIE`, `NIE PRZESZŁO: build`; (c) `--build` przechodzi → brak linii `nie uruchomiono`; (d) ścieżka bez `--build` → dokładnie `nie uruchomiono: build (brak --build); pełny vitest (tylko tests/unit/scripts/scripts-executable.test.ts)`; (e) ścieżka z `--build` → `nie uruchomiono: pełny vitest (tylko <ścieżka>)`; (f) test `scripts-executable.test.ts` zawiera `scripts/verify-summary.py` (dopisane do `EXECUTABLE`).
- [ ] **Step 2: Uruchomić** `npx vitest run tests/unit/scripts/verify-summary tests/unit/scripts/scripts-executable.test.ts` → FAIL.
- [ ] **Step 3: Zaimplementować** `render` i wyliczanie `failed` (kod ≠ 0, timeout, parsowanie, `testów: 0`); `main()` zwraca 0/1. Nagłówek `#!/usr/bin/env python3` i docstring z użyciem jak w `approve-check.py`.
- [ ] **Step 4: Nadać tryb:** `chmod +x scripts/verify-summary.py && git update-index --add --chmod=+x scripts/verify-summary.py` (repo ma `fileMode=false`).
- [ ] **Step 5: Uruchomić** wszystkie testy z Step 2 → PASS.
- [ ] **Step 6: Commit** `feat(verify-summary): build, status końcowy i tryb pliku`.

---

### Task 8: Próba na prawdziwych narzędziach

**Files:** brak zmian w repo (chyba że próba wykaże błąd).

- [ ] **Step 1:** `python3 -I scripts/verify-summary.py tests/unit/scripts/scripts-executable.test.ts` w repo. Oczekiwane: trzy sekcje z prawdziwymi liczbami, `nie uruchomiono: build (brak --build); pełny vitest (tylko …)`, ścieżka logów; exit 0, gdy repo jest zielone.
- [ ] **Step 2:** Wywołaj też prawdziwą porażkę (jednorazowy plik jak w Task 1, potem skasuj) i sprawdź, że wynik pokazuje `plik:linia`. Porównaj liczby z `npx tsc --noEmit` i `npm run lint` uruchomionymi osobno (zgodność błędów i ostrzeżeń). Różnica = błąd parsera: dodaj próbkę i test, popraw.
- [ ] **Step 3:** `git status` → brak nowego `.vitest/` w drzewie.
- [ ] **Step 4:** Pełne `npx vitest run` na nowych testach i `npm run lint` → zielone; commit poprawek, jeśli były.

## Self-review

- Pokrycie spec: testy 1–12 spec → Task 3 (11, 12), 4 (3, 4), 5 (2, 5, 7), 6 (6), 7 (1, 9, 10), 2 (8). Reguły 1–5, flagi, bezpieczeństwo ścieżek, katalog 0700: pokryte.
- Poza planem (spec: „osobne kroki”): `approve-check.py`, `/verify`, Kodeks.
