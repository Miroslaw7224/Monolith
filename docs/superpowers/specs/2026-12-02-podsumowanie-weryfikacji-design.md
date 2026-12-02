# Podsumowanie weryfikacji (`scripts/verify-summary.py`): design

Data: 2026-12-02. Status: po przeglądzie `agy` i `cursor` (Grok 4.7), poprawki naniesione; do akceptacji użytkownika.

## Po co

`/verify` zleca `tsc`, `vitest` i `lint` cursorowi, który streszcza wynik. Subskrypcja cursora się kończy, a wtedy pełne wyniki wracają do Claude i zjadają tokeny. Potrzebny jest deterministyczny skrypt, który robi to samo streszczenie bez modelu. Wzorzec zapożyczony z `rtk` (filtry czytają wynik w JSON, a przy porażce parsowania wracają do surowego tekstu), bez jego haka, proxy i telemetrii (karty: `rtk`, `headroom` w Knowledge).

## Zakres

- Jeden skrypt `scripts/verify-summary.py` (Python 3, tylko biblioteka standardowa, jak `approve-check.py`).
- Zawsze uruchamia wszystkie trzy komendy, także gdy pierwsza padnie (wynik jednej nie zasłania pozostałych): `npx tsc --noEmit`, `npx vitest run [ścieżki]`, lint; z argumentem `--build` dochodzi `npm run build`. Każda komenda działa jako podproces bez terminala (PTY) i z limitem czasu 600 s.
- Skrypt woła narzędzia sam, więc nie przechodzi przez `approve-check.py` (ta lista dotyczy tylko poleceń zatwierdzanych pomocnikom). Postać komend jest inna niż w `/verify` (flagi JSON zapisujące do pliku); to dozwolone, bo to nie wywołanie pomocnika.
- Nie dotyka vaulta ani `Vault/`; zapisuje tylko pełne logi do katalogu tymczasowego.
- Poza zakresem: hak w Claude Code, przepisywanie komend, proxy API, kompresja czegokolwiek poza tymi trzema wynikami, zmiana `/verify` i listy zgód (osobny krok po zielonych testach skryptu).

## Wyjście (kontrakt)

Dla każdej komendy jedna sekcja: komenda, **kod wyjścia**, liczby i lista problemów. Kod wyjścia i komenda są zawsze pełne i nie są streszczane (wymóg Kodeksu DOWODY).

```
npx tsc --noEmit        exit 2   błędów: 3
  src/a.ts:12  TS2322 Type 'string' is not assignable to type 'number'
npx vitest run          exit 1   testów: 412, nie przeszło: 2
  tests/unit/x.test.ts:41  nazwa testu: oczekiwano 3, jest 4
lint                    exit 0   błędów: 0, ostrzeżeń: 4
nie uruchomiono: build (brak --build)
NIE PRZESZŁO: tsc, vitest
pełne logi: <katalog z mkdtemp>/{tsc,vitest,lint}.log
```

Zasady:

1. `PRZESZŁO` tylko gdy każdy kod wyjścia to 0, wszystkie wyniki dały się sparsować, a vitest uruchomił co najmniej jeden test (`passWithNoTests` w konfiguracji zamieniłoby literówkę w ścieżce w fałszywe zielone: `testów: 0` to `NIE PRZESZŁO`). W przeciwnym razie ostatnia linia to `NIE PRZESZŁO` i nazwy komend z błędem. Linia „nie uruchomiono: …” jest zawsze obecna, gdy pominięto `build` albo zawężono vitest do ścieżek (z listą ścieżek).
   **Kod wyjścia skryptu:** 0 tylko przy `PRZESZŁO`; 1 gdy jakaś komenda nie przeszła, padła, przekroczyła czas lub nie dała się sparsować; 2 przy błędnych argumentach (komendy nie startują).
2. Lista problemów jest ucięta do 20 pozycji na komendę; ucięcie jest nazwane („i 15 więcej, zob. log”), nie ciche.
3. Gdy nie da się sparsować wyniku (zmiana formatu narzędzia), skrypt nie zgaduje: wypisuje ostatnie 40 linii surowego wyniku i oznacza sekcję `PARSOWANIE NIE POWIODŁO SIĘ`, a to samo w sobie daje `NIE PRZESZŁO` (także przy kodzie 0 procesu). Kod wyjścia komendy zawsze pochodzi z procesu, nigdy z parsowania.
4. Pełny log każdej komendy trafia do pliku w katalogu z `tempfile.mkdtemp(prefix="verify-summary-")` (uprawnienia 0700, bez kolizji dwóch startów); ścieżka jest w wyniku, żeby streszczenie dało się zweryfikować.
5. Skrypt nie skraca niczego, czego nie rozumie: nieznany format = surowy ogon, nie pusty wynik.

## Jak parsuje (ustalone w przeglądzie, potwierdzić na próbkach w planie)

- **vitest 5.1.2:** `--reporter=json --outputFile=<katalog z mkdtemp>/vitest.json`. Bez `--outputFile` reporter pisze do `<repo>/.vitest/json/output.json` (katalog spoza `.gitignore`), a stdout bywa mieszany z `console.log` testów. Nazwy plików w wyniku są absolutne (skrypt skraca je do ścieżek względnych), a `failureMessages` to stack (do komunikatu bierze się pierwszą linię).
- **eslint 10.16:** bezpośrednio `npx eslint app lib src tests contexts proxy.ts -f json -o <katalog>/lint.json` (ta sama lista ścieżek co `npm run lint`; ominięcie `npm run` usuwa nagłówek `> monolith@…` ze stdout). Przy kodzie 0 osobno liczy błędy i ostrzeżenia (ostrzeżenia nie dają kodu ≠ 0).
- **tsc 6.0.3:** bez PTY wypisuje `plik(linia,kol): error TSxxxx: komunikat`; na terminalu włączałby się tryb `pretty` i wzorzec by nie pasował, dlatego podproces dostaje `--pretty false`. Nieznany format = surowy ogon.
- **build** (tylko `--build`): bez parsowania; przy kodzie ≠ 0 surowy ogon 40 linii (bez etykiety błędu parsowania). Uwaga: zapisuje `.next/` i koliduje z `npm run dev` na porcie 3100 (jak w `/verify`).

## Bezpieczeństwo

- Komendy są stałą listą w kodzie, bez składania z wejścia użytkownika. Ścieżki testów z argumentów przechodzą walidację: tylko znaki z tego samego wzorca co `approve-check.py` (`TOKEN`), względne, bez `..`, bez `~`, bez ukośnika odwrotnego, bez wiodącego `-`, po `Path.resolve()` leżą pod katalogiem repozytorium i istnieją; inaczej kod wyjścia 2.
- Brak sieci, brak haków, brak przepisywania komend, brak zapisu poza katalogiem tymczasowym.
- Nie ma tu wywołania LLM, więc sekcja 6 Kodeksu (BEZP) nie dotyczy; sekcja DOWODY dotyczy (kod wyjścia, komenda, liczby).

## Testy (TDD, `tests/unit/scripts/verify-summary/`)

Przypadki z oczekiwanymi wartościami, bez uruchamiania prawdziwych narzędzi (wyniki z plików próbek):

1. wszystkie trzy exit 0 → `PRZESZŁO`, exit skryptu 0, liczby zgodne z próbką, linia „nie uruchomiono: build”;
2. vitest z 2 nieudanymi → `NIE PRZESZŁO`, dwie pozycje `plik:linia`, exit skryptu 1;
3. tsc z 3 błędami → trzy pozycje, exit komendy 2 przepisany z procesu, a vitest i lint nadal uruchomione (dwie porażki naraz);
4. dokładnie 20 błędów → 20 pozycji bez linii „więcej”; 21 błędów → 20 pozycji i „i 1 więcej”; 0 błędów → brak listy;
5. uszkodzony JSON vitest → `PARSOWANIE NIE POWIODŁO SIĘ`, 40 linii ogona, `NIE PRZESZŁO` nawet przy exit 0 procesu;
6. lint: tylko ostrzeżenia (exit 0) → `błędów: 0, ostrzeżeń: N` i `PRZESZŁO`; błędy → pozycje `plik:linia`; uszkodzony JSON lint → jak w pkt 5;
7. vitest z `testów: 0` (literówka w ścieżce) → `NIE PRZESZŁO`;
8. ścieżki odrzucane kodem 2 (komenda nie startuje): `..`, `-flaga`, absolutna, `~`, z ukośnikiem odwrotnym, nieistniejąca;
9. argument `--build`: dodaje `npm run build`; przy jego porażce ogon 40 linii i `NIE PRZESZŁO`; bez `--build` linia „nie uruchomiono: build”;
10. zawężenie ścieżkami: w wyniku linia „nie uruchomiono: pełny vitest (tylko <ścieżki>)”;
11. log każdej komendy leży pod wypisaną ścieżką (test odczytuje plik i porównuje z wyjściem próbki, ASERCJE-8).

## Powiązane zmiany (osobne kroki, po zielonych testach)

- `scripts/approve-check.py`: dopisanie komendy `scripts/verify-summary.py [ścieżki]` do listy zgód (test w `tests/unit/scripts/ask-helper/`); wymaga jawnej zgody użytkownika.
- `.claude/commands/verify.md`: wariant bez cursora wołający skrypt bezpośrednio (cursor zostaje, dopóki działa subskrypcja).
- Kodeks: komunikat skryptu spełnia DOWODY-3 tylko, jeśli niezweryfikowane obszary (np. nieuruchomiony `build`) są nazwane; skrypt wypisuje „nie uruchomiono: build”.

## Decyzje do potwierdzenia

1. Język: Python 3 (spójny z `approve-check.py`, testowalny) zamiast `tsx`. Polecam Python.
2. Limit 20 pozycji na komendę, ogon 40 linii i limit czasu 600 s (domyślne, do zmiany argumentem).

## Przegląd specu

`agy` (model z panelu; pasek nie potwierdził przełączenia na `neon`) i `cursor` (Grok 4.7 high) niezależnie wskazali te same luki: format vitest i `--outputFile`, czystość JSON lintu, kod wyjścia skryptu, linia „nie uruchomiono”, walidacja ścieżek i `passWithNoTests`, katalog tymczasowy, ostrzeżenia lintu. Oboje uznali zakres za właściwy.
