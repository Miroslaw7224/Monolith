# Podsumowanie weryfikacji (`scripts/verify-summary.py`): design

Data: 2026-12-02. Status: po przeglądzie `agy` i `cursor` (Grok 4.7), poprawki naniesione; do akceptacji użytkownika.

## Po co

`/verify` zleca `tsc`, `vitest` i `lint` cursorowi, który streszcza wynik. Subskrypcja cursora się kończy, a wtedy pełne wyniki wracają do Claude i zjadają tokeny. Potrzebny jest deterministyczny skrypt, który robi to samo streszczenie bez modelu. Wzorzec zapożyczony z `rtk` (filtry czytają wynik w JSON, a przy porażce parsowania wracają do surowego tekstu), bez jego haka, proxy i telemetrii (karty: `rtk`, `headroom` w Knowledge).

## Zakres

- Jeden skrypt `scripts/verify-summary.py` (Python 3, tylko biblioteka standardowa, jak `approve-check.py`).
- Zawsze uruchamia wszystkie trzy komendy, także gdy pierwsza padnie (wynik jednej nie zasłania pozostałych): `npx tsc --noEmit`, `npx vitest run [ścieżki]`, lint; z argumentem `--build` dochodzi `npm run build`. Każda komenda działa jako podproces bez terminala (PTY) i z limitem czasu 600 s.
- Skrypt woła narzędzia sam, więc nie przechodzi przez `approve-check.py` (ta lista dotyczy tylko poleceń zatwierdzanych pomocnikom). Postać komend jest inna niż w `/verify` (flagi JSON zapisujące do pliku); to dozwolone, bo to nie wywołanie pomocnika.
- Nie dotyka vaulta ani `Vault/`; zapisuje tylko pełne logi i surowe raporty JSON do katalogu tymczasowego (z jednym wyjątkiem: `npm run build` z `--build` zapisuje `.next/`, jak dotąd).
- Poza zakresem: hak w Claude Code, przepisywanie komend, proxy API, kompresja czegokolwiek poza tymi trzema wynikami, zmiana `/verify` i listy zgód (osobny krok po zielonych testach skryptu).

## Wyjście (kontrakt)

Dla każdej komendy jedna sekcja: krótka etykieta, **kod wyjścia**, liczby i lista problemów. Pełne argv (dokładna komenda ze wszystkimi flagami) jest pierwszą linią logu tej komendy; etykieta w wyniku to skrót. Kod wyjścia komendy nie jest streszczany (wymóg Kodeksu DOWODY).

```
tsc                     exit 2   błędów: 3
  src/a.ts:12  TS2322 Type 'string' is not assignable to type 'number'
vitest                  exit 1   testów: 412, nie przeszło: 2
  tests/unit/x.test.ts:41  nazwa testu: oczekiwano 3, jest 4
lint                    exit 0   błędów: 0, ostrzeżeń: 4
nie uruchomiono: build (brak --build); pełny vitest (tylko tests/unit/x.test.ts)
NIE PRZESZŁO: tsc, vitest
pełne logi i raporty: <katalog z mkdtemp>/{tsc,vitest,lint}.log, vitest.json, lint.json
```

Zasady:

1. `PRZESZŁO` tylko gdy każdy kod wyjścia to 0, wszystkie wyniki dały się sparsować, a vitest uruchomił co najmniej jeden test (`passWithNoTests: true` w konfiguracji zamieniłoby istniejący plik bez testów w fałszywe zielone: `testów: 0` to `NIE PRZESZŁO`). W przeciwnym razie linia statusu to `NIE PRZESZŁO: <nazwy komend>`. Jedna linia „nie uruchomiono: …” wymienia po średniku wszystko pominięte: `build (brak --build)` i/lub `pełny vitest (tylko <ścieżki>)`; jest zawsze obecna, gdy cokolwiek pominięto.
   **Kod wyjścia skryptu:** 0 tylko przy `PRZESZŁO`; 1 gdy jakaś komenda nie przeszła, padła, przekroczyła czas lub nie dała się sparsować; 2 przy błędnych argumentach lub nieznanej fladze (komendy nie startują). Flagi: `--build`, `--limit N` (domyślnie 20), `--tail N` (40), `--timeout S` (600); wartość nienumeryczna lub ≤ 0 → kod 2.
2. Lista problemów jest ucięta do 20 pozycji na komendę; ucięcie jest nazwane („i 15 więcej, zob. log”), nie ciche.
3. Gdy nie da się sparsować wyniku (zmiana formatu narzędzia), skrypt nie zgaduje: wypisuje ostatnie 40 linii surowego wyniku (stdout i stderr procesu; gdy raport JSON jest uszkodzony lub go brak, nadal to ogon logu procesu) i oznacza sekcję `PARSOWANIE NIE POWIODŁO SIĘ`, a to samo w sobie daje `NIE PRZESZŁO` (także przy kodzie 0 procesu). Kod wyjścia komendy zawsze pochodzi z procesu, nigdy z parsowania. Przekroczenie czasu to `exit: timeout` (proces zabity, częściowy log zachowany), a skrypt kończy się kodem 1. Dotyczy to też `tsc` z kodem ≠ 0 bez ani jednego dopasowania `plik(linia,kol): error TSxxxx` (np. zły `tsconfig`): to nie „błędów: 0”, tylko błąd parsowania.
4. Pełny log każdej komendy (argv, stdout, stderr) oraz surowe raporty `vitest.json` i `lint.json` trafiają do plików w katalogu z `tempfile.mkdtemp(prefix="verify-summary-")` (uprawnienia 0700, bez kolizji dwóch startów); ścieżka jest w wyniku, żeby streszczenie dało się zweryfikować.
5. Skrypt nie skraca niczego, czego nie rozumie: nieznany format = surowy ogon, nie pusty wynik.

## Jak parsuje (ustalone w przeglądzie, potwierdzić na próbkach w planie)

- **vitest 5.1.2:** `--reporter=json --outputFile=<katalog z mkdtemp>/vitest.json`. Bez `--outputFile` reporter pisze do `<repo>/.vitest/json/output.json` (katalog spoza `.gitignore`), dlatego skrypt zawsze podaje `--outputFile`; na stdout zostaje tylko krótka informacja o zapisie raportu. Nazwy plików w wyniku są absolutne (skrypt skraca je do ścieżek względnych), a `failureMessages` to stack (do komunikatu bierze się pierwszą linię).
- **eslint 10.16:** bezpośrednio `npx eslint app lib src tests contexts proxy.ts -f json -o <katalog>/lint.json` (ta sama lista ścieżek co `npm run lint`; ominięcie `npm run` usuwa nagłówek `> monolith@…` ze stdout). Przy kodzie 0 osobno liczy błędy i ostrzeżenia (ostrzeżenia nie dają kodu ≠ 0). `filePath` w wyniku jest absolutny; skrypt skraca go do ścieżki względnej, jak przy vitest.
- **tsc 6.0.3:** bez PTY wypisuje `plik(linia,kol): error TSxxxx: komunikat`; na terminalu włączałby się tryb `pretty` i wzorzec by nie pasował, dlatego podproces dostaje `--pretty false`. Komunikat bywa wieloliniowy: do listy bierze się pierwszą linię, ślad w logu. Nieznany format = surowy ogon.
- **build** (tylko `--build`): bez parsowania; przy kodzie ≠ 0 surowy ogon 40 linii (bez etykiety błędu parsowania). Uwaga: zapisuje `.next/` i koliduje z `npm run dev` na porcie 3100 (jak w `/verify`).

## Bezpieczeństwo

- Komendy są stałą listą w kodzie, bez składania z wejścia użytkownika. Ścieżki testów z argumentów przechodzą walidację: tylko znaki z tego samego wzorca co `approve-check.py` (`TOKEN`), względne, bez `..`, bez `~`, bez ukośnika odwrotnego, bez wiodącego `-`, po `Path.resolve()` leżą pod katalogiem repozytorium i istnieją; inaczej kod wyjścia 2.
- Brak sieci, brak haków, brak przepisywania komend, brak zapisu poza katalogiem tymczasowym (wyjątek: `.next/` przy `--build`).
- Nie ma tu wywołania LLM, więc sekcja 6 Kodeksu (BEZP) nie dotyczy; sekcja DOWODY dotyczy (kod wyjścia, komenda, liczby).

## Testy (TDD, `tests/unit/scripts/verify-summary/`)

Przypadki z oczekiwanymi wartościami, bez uruchamiania prawdziwych narzędzi (wyniki z plików próbek):

1. wszystkie trzy exit 0 → `PRZESZŁO`, exit skryptu 0, liczby zgodne z próbką, linia „nie uruchomiono: build”;
2. vitest z 2 nieudanymi → `NIE PRZESZŁO`, dwie pozycje `plik:linia`, exit skryptu 1;
3. tsc z 3 błędami (exit 2) i vitest z 1 nieudanym → trzy pozycje tsc, jedna vitest, linia `NIE PRZESZŁO: tsc, vitest`, lint nadal uruchomiony, exit skryptu 1; plus tsc z kodem 1 i zero dopasowań (zły `tsconfig`) → `PARSOWANIE NIE POWIODŁO SIĘ` i ogon 40 linii;
4. dokładnie 20 błędów → 20 pozycji bez linii „więcej”; 21 błędów → 20 pozycji i dokładnie „i 1 więcej, zob. log” (ten sam literał co w regule 2); 0 błędów → brak listy;
5. uszkodzony JSON vitest → `PARSOWANIE NIE POWIODŁO SIĘ`, 40 linii ogona, `NIE PRZESZŁO` nawet przy exit 0 procesu;
6. lint: tylko ostrzeżenia (exit 0) → `błędów: 0, ostrzeżeń: N` i `PRZESZŁO`; błędy → pozycje `plik:linia`; uszkodzony JSON lint → jak w pkt 5;
7. vitest z `testów: 0` (istniejący plik bez testów, np. `src/a.ts`) → `NIE PRZESZŁO`; nieistniejąca ścieżka (literówka) kończy się kodem 2 jeszcze przed startem (pkt 8);
8. ścieżki i argumenty odrzucane kodem 2 (komendy nie startują): `..`, `-flaga`, absolutna, `~`, z ukośnikiem odwrotnym, nieistniejąca, `--timeout abc`, `--limit 0`, nieznana flaga;
9. argument `--build`: dodaje `npm run build`; przy jego porażce ogon 40 linii i `NIE PRZESZŁO`; bez `--build` linia „nie uruchomiono: build”;
10. zawężenie ścieżkami bez `--build` → jedna linia „nie uruchomiono: build (brak --build); pełny vitest (tylko <ścieżki>)”; ze ścieżkami i z `--build` → tylko część o vitest;
11. log każdej komendy leży pod wypisaną ścieżką, pierwsza linia to pełne argv (test odczytuje plik i porównuje z wyjściem próbki, ASERCJE-8), katalog ma tryb 0700;
12. przekroczenie czasu (próbka procesu, który nie kończy się, z krótkim `--timeout`) → `exit: timeout`, zachowany częściowy log, exit skryptu 1; proces, który pada (np. kod 137 bez wyniku) → exit skryptu 1 i ogon logu;

## Powiązane zmiany (osobne kroki, po zielonych testach)

- `scripts/approve-check.py`: dopisanie komendy `scripts/verify-summary.py [ścieżki]` do listy zgód (test w `tests/unit/scripts/ask-helper/`); wymaga jawnej zgody użytkownika.
- `.claude/commands/verify.md`: wariant bez cursora wołający skrypt bezpośrednio (cursor zostaje, dopóki działa subskrypcja).
- Kodeks: komunikat skryptu spełnia DOWODY-3 tylko, jeśli niezweryfikowane obszary (np. nieuruchomiony `build`) są nazwane; skrypt wypisuje „nie uruchomiono: build”.

## Decyzje do potwierdzenia

1. Język: Python 3 (spójny z `approve-check.py`, testowalny) zamiast `tsx`. Polecam Python.
2. Limit 20 pozycji na komendę, ogon 40 linii i limit czasu 600 s (domyślne, flagi `--limit`, `--tail`, `--timeout`).

## Przegląd specu

`agy` (model z panelu; pasek nie potwierdził przełączenia na `neon`) i `cursor` (Grok 4.7 high) niezależnie wskazali te same luki: format vitest i `--outputFile`, czystość JSON lintu, kod wyjścia skryptu, linia „nie uruchomiono”, walidacja ścieżek i `passWithNoTests`, katalog tymczasowy, ostrzeżenia lintu. Oboje uznali zakres za właściwy.

Runda 2 (po poprawkach): oba przeglądy uznały narzędzia i wersje za zgodne z repo (`package.json`, `vitest.config.ts`) i wskazały jeszcze: zapis surowych raportów JSON razem z logami, regułę dla `tsc` z kodem ≠ 0 bez dopasowań, `exit: timeout`, flagi `--limit`, `--tail`, `--timeout`, jedną składnię linii „nie uruchomiono”, spójne literały w testach i drobne niespójności redakcyjne. Wszystko naniesione.
