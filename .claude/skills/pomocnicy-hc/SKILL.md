---
name: pomocnicy-hc
description: "Jak zlecać pracę pomocnikom agy i cursor (scripts/ask-helper.sh, hc, /consult, /verify): tier, --fresh/--keep, kody wyjścia, checklisty promptu i wyniku. Użyj przed każdym zleceniem pomocnikowi (szukanie w wielu plikach, testy, lint, review diffa), gdy ask-helper zwraca kod inny niż 0 i gdy pomocnik czeka na zgodę (blocked): które polecenia wolno ci zatwierdzić."
---

# Pomocnicy agy i cursor (herdr-core / `hc`)

Reguły zawsze obowiązujące (co delegować, czego nie delegować, sprawdzenie pomocników przed końcem zadania) są
w `CLAUDE.md`, sekcja „Współpraca wielu agentów". Ten skill opisuje, **jak** zlecić zadanie, żeby wróciło krótkie
i poprawne, bez drugiej rundy, oraz które polecenia pomocnika wolno mi zatwierdzić (sekcja „Zgody” na końcu).
Pomocnik jest zawsze nazwanym terminalem `hc` widocznym u użytkownika; `agy -p` / `cursor-agent -p` są zakazane.

## Kiedy delegować

- **Weryfikacja:** po większej zmianie (refaktor, logika zapisu do vaulta, migracje) jeden pomocnik robi niezależny
  review diffa; drugi może sprawdzić inny aspekt (testy / edge-case'y). Opinie to hipotezy: sprawdź w kodzie, zanim
  cokolwiek zmienisz.
- **Doradztwo:** dwa równie dobre podejścia albo niepewność co do biblioteki/API → krótkie, konkretne pytanie o drugą
  opinię.
- **Drobne prace (`--role task`):** mechaniczne, dobrze określone zmiany (nazwy, literówki, drobne testy, formatowanie,
  szkielety plików). Wskaż dokładnie pliki.
- **Pełna weryfikacja:** `/verify [build] [ścieżki]` = `tsc --noEmit` + `vitest run` + `lint`; domyślnie lokalny skrypt
  `scripts/verify-summary.py`, a z argumentem `cursor` jedno zlecenie dla cursora z `--approve-allowed` (`.claude/commands/verify.md`; „przeszło" tylko gdy wszystkie pozycje są w `PRZESZŁO`,
  każda z `exit 0`).
- Delegowanie ma sens, gdy daje niezależne spojrzenie albo oszczędza mocny model. Rzecz na jeden `grep`/`Read` zrób sam.

## Modele pomocników

| Kto                         | Domyślnie                                            | Mocniejszy, tylko gdy trzeba                      |
| --------------------------- | ---------------------------------------------------- | ------------------------------------------------- |
| `agy` (limit Google AI Pro) | model ustawiony w panelu (skrypt go nie zmienia)     | `AGY_DEEP_TAG` + `--tier deep`                    |
| `cursor` (abonament Cursor) | `--tier light` = Composer 2.5, zawsze (także review) | `--tier deep` = Auto, tylko na prośbę użytkownika |

- Dla cursora `ask-helper.sh` dobiera tier sam (`--role review` → deep, reszta → light) i wysyła `/model` tylko, gdy
  pasek pokazuje inny model. Dla `agy` domyślnie działa `--tier none`: nazwy jego modeli się zmieniają, więc skrypt
  nie ma żadnej domyślnej. `--tier none` zostawia model bez zmian.
- Cursor: zawsze `--tier light`. Przy `--role review` dopisz to sam, bo skrypt dobrałby `deep` (pamięć „Cursor: Composer 2.5 bez fast"; sprawdź pasek panelu).
- `--tier grok` (tylko cursor) = Grok 4.7 High bez fast, gdy użytkownik prosi o Groka, np. o drugą opinię w dyskusji.
  W panelu Cursora `/model` przyjmuje tylko podstawowe ID z okna wyboru (`grok-4.7`, `composer-2.5`); warianty
  z `cursor-agent models` (`grok-4.7-high`) zostawiają otwarte okno wyboru, które połknęłoby zadanie. Skrypt wtedy
  zamyka je `esc` i kończy kodem 1 bez wysłania zadania; inny model ustawisz przez `CURSOR_GROK=<ID z okna wyboru>`.
- Inny model `agy`: `AGY_DEEP_TAG=<nazwa> scripts/ask-helper.sh --tier deep …` (tak samo `AGY_LIGHT_TAG` z
  `--tier light`); aktualne nazwy daje `agy models`. Gdy okno wyboru nie znajdzie nazwy, skrypt zamyka je `esc`
  i kończy kodem 1 bez wysłania zadania. Ciężkie review można tak zlecić modelowi Claude (`AGY_DEEP_TAG=Opus`):
  liczy się do limitu Google, nie Claude Pro.

## Czyszczenie kontekstu pomocnika

`ask-helper.sh` robi `/clear` przed zadaniem automatycznie: przy `--role review` (niezależna opinia), co 5 zadań
(`CLEAR_EVERY`) albo gdy pasek pokazuje zajętość kontekstu ≥ 40% (`CLEAR_PCT`, odczyt działa dla Cursora).

- `--fresh`: nowy, niezwiązany temat, np. kolejna niezależna karta makiety albo moduł → zawsze czyść. Stary kontekst
  zużywa limit i miesza style.
- `--keep`: dopytanie albo poprawka tego samego zadania → nie czyść; wtedy nie powtarzaj kontekstu w prompcie.
- Odpowiedź jest ucinana do 40 linii (`--max-lines`); pełną daje `--max-lines 0`.

## Wywołanie i kody wyjścia

```bash
scripts/ask-helper.sh [--role advice|review|task] [--tier light|deep|grok|none] [--fresh|--keep] [--timeout S] <agy|cursor> "prompt"
```

- `--role advice` (domyślnie) i `review`: pomocnik tylko czyta i odpowiada. `--role task`: może edytować pliki.
- Komenda `/consult <agy|cursor|both> <zadanie>` robi to samo.
- Kody: 0 ok, 1 błąd (np. nie znaleziono pomocnika albo nie ustawiono modelu; powód jest na stderr), 2 czeka na zgodę
  (`blocked`), 3 timeout, 4 (tylko `--collect`) brak odpowiedzi nawet na zapytanie kontrolne.
- **Kod 3** → `scripts/ask-helper.sh --collect [--timeout S] <agy|cursor>`, nie wysyłaj zadania drugi raz. Czeka na
  wynik ostatniego zadania (nonce w `~/.local/state/ask-helper/last-<nazwa>.json`); po trzech próbach przy spokojnym
  ekranie sam wysyła raz zapytanie kontrolne. Kod 3 przy `--collect` = wywołaj ponownie; kod 4 = raport dla
  użytkownika (ostatnie linie panelu na stderr). Decyzje: `scripts/collect-decide.py`.
- **Kod 2** → przeczytaj prośbę w panelu (`hc read <terminal>`) i zatwierdź albo poproś użytkownika według sekcji
  „Zgody na zatwierdzanie poleceń pomocników” poniżej. Po zgodzie (moja albo użytkownika: „zatwierdziłem", „ok")
  od razu raz wywołuję `scripts/ask-helper.sh --collect <agy|cursor>` i nie czekam na prośbę o odbiór wyniku;
  zadania nie wysyłam drugi raz.
- **Kod 1** → przeczytaj powód na stderr. Błąd tieru albo modelu popraw w wywołaniu (zob. „Modele pomocników”).
  Brak pomocnika (także w `scripts/helpers.sh status`) → najpierw sprawdź `pwd`: skrypty szukają pomocnika
  `<rola>-<projekt>` po repozytorium katalogu roboczego, więc po pracy w innym repo (np. NEXUS) wróć do katalogu Monolith
  i powtórz. Dopiero gdy brak jest także stamtąd, poproś użytkownika o `open-agent <rola>` w panelu w katalogu Monolith
  i czekaj na potwierdzenie. `open-agent` daje etykietę `watched=1`. `scripts/helpers.sh up` startuje pomocnika w tle, niewidocznego: tylko na wyraźną prośbę.
- `--approve-allowed` (tylko z `--role task`, do testów/lintu/builda): skrypt sam zatwierdza (`y`, jednorazowo)
  wyłącznie polecenia z listy zgód (`npx tsc --noEmit`, `npx vitest run [ścieżki]`, `npm run lint`, `npm run build`,
  z opcjonalnym `cd <Monolith> && ` i ` 2>&1`). Decyduje `scripts/approve-check.py` (testy:
  `tests/unit/scripts/ask-helper/`); log: `~/.local/state/ask-helper/approvals.log`. Wszystko inne kończy się kodem 2.
  Gdy skrypt zakończy się na dialogu spoza listy, cursor pracuje dalej sam: kolejne dialogi czytaj w panelu.

## Terminale i środowisko

- Cursor działa w nazwanym terminalu `cursor-monolith` (pasek „Composer 2.5"). `ask-helper.sh cursor` znajduje go sam
  (`hc get <terminal>` → `foreground.argv` zawiera `cursor-agent`), więc nie podawaj `--target`.
- Adres terminala zmienia się po restarcie core: sprawdź `hc ls`.
- Nie czekaj na Cursora przez `hc wait` (wisi); wynik wraca z `ask-helper.sh` albo z `hc read <terminal>`.
- Watcher `watch-monolith` po 10 minutach bezczynności zamyka tylko pomocników bez `watched=1` (nigdy pracującego ani
  czekającego na zgodę); podpiętych zamyka użytkownik albo `scripts/helpers.sh down --force`.
- Pomocnicy działają w `~/projects/Brain_7224/Monolith`: ścieżki w prompcie względem tego katalogu, do NEXUS przez
  `../NEXUS/...`. Uprawnienia komend cursora są w globalnym `~/.cursor/cli-config.json`
  (`Brain_7224/.cursor/cli.json` nie jest wczytywany).

## Checklista promptu

Pomocnicy nie widzą tej rozmowy, więc prompt musi wystarczyć sam:

1. Cel w jednym zdaniu i dokładna lista plików (dla `--role task`: tylko te pliki wolno zmienić).
2. Ograniczenia: czego nie ruszać, czego nie uruchamiać.
3. Format odpowiedzi: „przeszło" (przy komendach: z kodem wyjścia każdej) albo lista `plik:linia + przyczyna`; zakończenie `GOTOWE: …` / `UTKNĄŁEM: …`.

### Dodatkowo przy `--role task` dla cursora

Composer 2.5 powtarzalnie psuje mechaniczne edycje tekstów. Dopisz do promptu zakazy:

- nie zmieniaj istniejących asercji testów ani ich nie luzuj (np. do regexa), żeby test przeszedł;
- nie dodawaj zmiennych środowiskowych przed komendą (`VITEST_MAX_WORKERS=1 npx vitest…` wypada z listy zgód);
- nie uruchamiaj `rm` ani `grep`, nie twórz plików pomocniczych, nie wychodź poza listę plików;
- zachowuj znaki typograficzne (`„…"`, `”`) i polskie teksty dosłownie;
- przy przenoszeniu tekstów do słownika: każdy literał też bez polskich liter (`Close`, `Ramka`) i tekst JSX w osobnej
  linii; zdanie ze znacznikami (`<b>`, `<code>`) rozbij na osobne klucze; liczba mnoga przez `t(key, { count })`, nie
  ręczny wybór `_one`/`_other`.

## Sprawdzenie wyniku

Po `--role task` sprawdź sam, zanim uznasz zadanie za zrobione:

- `git diff --stat`: czy zmieniły się tylko zlecone pliki, bez plików pomocniczych;
- testy (`/verify` albo wskazane ścieżki);
- przy migracji tekstów: skrypt porównujący wartości słownika z wersją z `main` (`git show main:<plik>`), grep po
  `>Tekst<`, po liniach z samym tekstem JSX i po `aria-label|title|placeholder="…"`; do tego review agy.

## Zgody na zatwierdzanie poleceń pomocników

- Jeśli pomocnik jest `blocked` (czeka na zgodę), przeczytaj prośbę w panelu (`hc read <terminal>`).
  **Zgoda użytkownika (2026-11-13):** wolno mi zatwierdzić (`hc keys <terminal> enter` = „Yes, run command”, jednorazowo)
  polecenia wyłącznie do odczytu, które nic nie zmieniają w kodzie ani w vaulcie: `head`, `cat`, `ls`, `grep`, `rg`, `find`
  (bez `-exec`/`-delete`), `git show|diff|log|status`, `wc`, `sed -n`. Nie wybieram opcji „always allow” (2 i 3).
  **Zgoda użytkownika (2026-11-16), rozszerzenie:** wolno mi zatwierdzać (jednorazowo, `hc keys <terminal> enter`) **każde
  polecenie TYLKO DO ODCZYTU, które niczego nie zmienia** (pliki, repozytoria, vault, ustawienia, stan systemu), także spoza
  listy powyżej, np. `git branch -a`, `git remote -v`, `git -C <ścieżka> …` z podkomendą odczytu, `tree`, `stat`, `file`, `du`, `pwd`.
  Warunki: przed zatwierdzeniem czytam pełne polecenie w panelu i sam stwierdzam, że nic nie zapisuje, nie kasuje, nie
  uruchamia kodu, nie łączy się z siecią i nie przekierowuje do pliku (`>`, `>>`, `tee`); zawiłe lub niejednoznaczne
  polecenia (pipe do interpretera, `-exec`, `xargs` z poleceniem zapisującym, `git branch <nazwa>`, `git remote add`,
  `git config` z wartością, `sed -i`) traktuję jak zapis. Opcji „always allow” (2 i 3) nadal nie wybieram.
  **Zgoda użytkownika (2026-11-13):** wolno mi też zatwierdzać (jednorazowo, `hc keys <terminal> enter`) polecenia
  testów i sprawdzeń, o które sam poprosiłem pomocnika, gdy działają zgodnie z moim poleceniem i nie modyfikują kodu:
  `npx tsc --noEmit`, `npx vitest run [ścieżki]`, `npm run lint`, `npm run build` (zapisuje tylko `.next/`), a także
  poprzedzające je `cd` do katalogu Monolith oraz doklejone przez pomocnika `2>&1` (samo łączenie stderr ze stdout,
  bez zapisu do pliku; inne przekierowania nadal nie). Przed zatwierdzeniem czytam panel (`hc read <terminal>`) i sprawdzam,
  że polecenie jest dokładnie tym, o co prosiłem. Nie zatwierdzam wariantów zapisujących: `--fix`, `-u`/`--update`,
  `--write`, `prettier`, `npm install`/`ci`, `npx` pobierającego pakiety spoza projektu, przekierowań, ani nic poza
  poleceniem z mojej prośby.
  **Zgoda użytkownika (2026-12-02):** wolno mi też zatwierdzać (jednorazowo) `scripts/verify-summary.py [ścieżki]`, bez flag,
  z opcjonalnym `cd <Monolith> && ` i ` 2>&1`; to skrypt tylko do odczytu (zapisuje wyłącznie logi w katalogu tymczasowym).
  Decyduje o tym `scripts/approve-check.py`.
  Wszystko inne (zapis, `rm`/`mv`/`cp`, przekierowania `>`/`>>`, `tee`, `git add|commit|push|checkout|reset`,
  `npm`/`npx`/`node`/`tsx` poza wymienionymi wyżej, instalacje, sieć, pipe do interpretera) nadal wymaga kliknięcia
  użytkownika: wtedy nie zatwierdzam, tylko go proszę.
