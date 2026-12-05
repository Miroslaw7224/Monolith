# Kuźnia, etap 1: karty usprawnień workspace i drugiego mózgu

Status: szkic do omówienia (2026-12-05). Nic nie zbudowano. Etap 2 (przeniesienie `uwagi.md`) ma osobny spec.

## Po co i dlaczego

W luźnym tygodniu zostaje sporo tokenów, a zbliża się reset limitu. Wtedy użytkownik chce jednym kliknięciem
kazać Claude'owi przejrzeć sposób pracy i zaproponować usprawnienia: `CLAUDE.md`, pamięć, skille, rutyny, aplikacje.
Propozycje mają leżeć w jednym miejscu, jako czytelne karty, i dać się sprawdzić po fakcie: czy poprawka coś
zmieniła, czy była zmianą pustą.

Dowód z tygodnia 2026-11-29..12-05 (z logów sesji): ok. 90 wiadomości „push / PR / merge” przy 57 scalonych PR,
20 próśb „czy coś z tego” (źródło do bazy wiedzy), 125 razy `/clear`. To są prace ręczne, które karty mają wyłapywać.

## Cele i nie-cele

Cele:

- osobna podaplikacja **Kuźnia**, otwierana w zakładce Monolith jak Design OS (wpis w `Vault/Apps/apps.yaml`, pola `dir` i `start`);
- karty w sekcjach Apps / Routines / Memory / Skills; każda karta to opis: problem, jak go rozwiązać, potencjalne korzyści;
- koszyk z notatką do każdej pozycji i przyciskiem „Kopiuj dla agenta”;
- przycisk „Analizuj”: składa gotowy prompt zawierający wyłącznie id liczników, liczby i mianowniki (bez cytatów z sesji i bez nazw projektów) do wklejenia w sesję Claude Code;
- pomiar „było / jest” przy kolejnym „Analizuj”; werdykt **działa / pusta zmiana** wybiera użytkownik klikiem.

Nie-cele (etap 1):

- aplikacja **nie woła modelu** (test `no-model-api` w Monolith to potwierdza; tu ta sama zasada);
- bez harmonogramu i bez pracy w tle;
- bez automatycznych werdyktów i bez „Pobierz .md”;
- bez sztywnych pól ze zgadywaniem „będzie lepiej”: żadnych pól oszczędności tokenów, wysiłku ani priorytetu; korzyść jest opisana słowami jako potencjalna;
- bez czytania treści plików pamięci: karty z pamięci tworzy sesja Claude Code, nie aplikacja;
- bez przenoszenia `uwagi.md` i bez zmian w `CLAUDE.md`, Kodeksie i skillach (etap 2, po zgodzie na pełne brzmienie).

Antycele (porażka nawet przy działającym kodzie): karta bez dowodu; wyciek treści z projektów `owner: work`;
zmiana w systemie bez wyraźnej zgody użytkownika.

## Decyzje użytkownika (2026-12-05)

- Nazwa: Kuźnia. Osobna podaplikacja w **osobnym repo** `~/projects/Brain_7224/Kuznia`, jak Design OS.
  Powód: folder w repo Monolith łamałby `tsc`, `vitest`, `eslint`, build produkcyjny z ikony i omijał guardy.
- Źródła kart: „Analizuj” na żądanie (**etap 1**) oraz stałe zbieranie pomysłów z wspólnej pracy i uwag do skilli.
  Stałe zbieranie wymaga reguły w `CLAUDE.md` (za zgodą), więc idzie do **etapu 2** razem z `uwagi.md`.
  W etapie 1 karty powstają tylko z „Analizuj”.
- Pomiar przy kolejnym „Analizuj”, bez osobnego zegara. Werdykt klika użytkownik.
- Etapy: 1 = aplikacja, 2 = przeniesienie `uwagi.md`.
- Notatki w koszyku zostają.
- Logi projektów `owner: work` są pomijane w całości (Kuźnia nie proponuje usprawnień pracy w `cg`).
- Kolejność kart: data utworzenia, najnowsze u góry. Bez priorytetu.
- Port **3103**. Wygląd zgodny z motywem Design OS (`../DesignOS/DESIGN.md`).
- Repo `Kuznia` na razie **tylko lokalnie**: `git init` bez zdalnego repo na GitHubie.

## Jak to działa

1. Użytkownik klika „Analizuj”. Aplikacja liczy z logów `~/.claude/projects/**/*.jsonl` stałą listę liczników
   (poniżej) i składa prompt: szablon z repo + blok liczb. Wklejenie do sesji Claude Code jest zgodą użytkownika.
   **Prywatność:** prompt każe sesji pominąć projekty `owner: work` i `Work/`, niczego nie cytować z sesji ani plików
   i w `evidence` podawać wyłącznie liczby (`Vault/Kuznia/` jest w `.gitignore` NEXUS od 2026-12-05, więc karty zostają
   lokalnie i nie mają kopii na GitHubie; reguły w prompcie zostają jako druga warstwa).
2. Sesja Claude Code tworzy karty jako pliki `Vault/Kuznia/cards/<id>.md`. Aplikacja nigdy nie tworzy kart; po
   utworzeniu zmienia w nich tylko `status`, `verdict`, `note` i `latest`.
3. Użytkownik przegląda karty: do koszyka / zrobione / pomiń, z notatką do pozycji. Zapis dotyczy tylko pliku tej karty.
4. „Kopiuj dla agenta” daje tekst z nagłówkiem „propozycja, wymaga zgody” i listą kart z koszyka. Zmiany w systemie
   robi sesja Claude Code dopiero po wyraźnej zgodzie.
5. Przy następnym „Analizuj” karty `done` z polem `metric` dostają nowy pomiar: „było X (mianownik A), jest Y (mianownik B)”.
   Użytkownik klika werdykt. Karta bez `metric` jest oceniana ręcznie.

## Liczniki (stała lista w kodzie, bez modelu)

Okno pomiaru jest stałe: **7 dni** wstecz od chwili „Analizuj”. Każdy licznik ma id, regułę i **mianownik**, a karta
pokazuje stawkę (wartość / mianownik), żeby cichy tydzień nie dawał fałszywego „działa”. Karta może wskazać tylko
licznik z tej listy; nowy licznik to zmiana kodu.

| id                  | wartość                                                                                                                                                 | mianownik                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `msg_push_pr_merge` | wiadomości użytkownika (`type=user`, bez `isSidechain`, tekst, nie `tool_result`), krótsze niż 200 znaków, ze słowem `push`, `PR`, `merge` lub `merguj` | wszystkie takie wiadomości tekstowe w oknie           |
| `msg_kb_source`     | wiadomości użytkownika z frazą „czy coś z tego”                                                                                                         | to samo                                               |
| `clear_count`       | wystąpienia `<command-name>/clear</command-name>`                                                                                                       | liczba sesji (plików `.jsonl` bez podagentów) w oknie |

Start celowo ma trzy liczniki (bez `cold_cache`: nie ma dowodu ani progu). Dokładne wyrażenia regularne i zamrożone
fixture ustala plan; spec wymaga tylko, by definicja była w jednym miejscu kodu i miała test.

Reguły danych: logi czytane tylko do odczytu, bez symlinków. Katalog w `~/.claude/projects/` jest mapowany na projekt
z `Vault/Projects/_registry.yaml` przez `local_path`; katalog z `owner: work`, z nieznanym `owner` albo bez wpisu w
rejestrze jest **pomijany w całości przed odczytem treści** (dopasowanie tylko przez równość zakodowanej nazwy katalogu; sesje z worktrees są pomijane, to świadoma strata dla bezpieczeństwa). Do aplikacji i do promptu idą wyłącznie id, liczby i
mianowniki.

## Format karty (`Vault/Kuznia/cards/<id>.md`)

Nagłówek YAML, treść Markdown (tekst, bez surowego HTML):

```yaml
id: skrot-push-pr-merge # [a-z0-9-], 1..60 znaków, równy nazwie pliku
created: 2026-12-05
section: routines # apps | routines | memory | skills
title: Jedno słowo zamiast „push, PR, merge” # max 120 znaków
status: new # new | cart | done | skipped
verdict: null # null | dziala | pusta
note: "" # notatka z koszyka, max 2000 znaków
metric: msg_push_pr_merge # opcjonalnie; bez niego pomiaru nie ma, werdykt ręczny
baseline: { date: 2026-12-05, window_days: 7, value: 12, denominator: 340 } # liczby ilustracyjne; sesja kopiuje blok liczników z promptu
latest: null # ten sam kształt co baseline; zapisuje aplikacja przy „Analizuj”
touches: ["skill:skrot-push-pr-merge"] # etykiety, nie ścieżki; bez `..` i bez `/` na początku
evidence: "12 z 340 wiadomości w oknie 7 dni (tylko liczby)"
```

Treść w trzech częściach (nagłówki `## Problem`, `## Jak rozwiązać`, `## Potencjalne korzyści`): **Problem** (co dziś robisz ręcznie i dowód), **Jak rozwiązać** (kroki agenta),
**Potencjalne korzyści** (słowami, jako możliwe, bez obiecanej liczby). Jedyne liczby w karcie to zmierzone fakty
(`baseline`, `latest`). Walidacja zod; błędna karta jest pokazana jako błąd z nazwą pliku, nie ignorowana po cichu.

## Gdzie co trafia

- Kod: repo `Kuznia` (Next.js jak Design OS, port 3103). Wzorzec struktury i testów:
  `docs/superpowers/specs/2026-12-02-design-os-design.md`.
- Dane: tylko `Vault/Kuznia/` (karty, zapis atomowy: plik tymczasowy w tym samym katalogu i `rename`).
  Zmienna `NEXUS_VAULT_PATH`. Wpis aplikacji w `Vault/Apps/apps.yaml` (id, name, url, port, dir, start; jednorazowo, za zgodą).
- Odczyt: logi sesji i `Vault/Projects/_registry.yaml`. Nic poza tym.
- Trasy (wszystkie tylko lokalnie): `GET /api/cards`; `PATCH /api/cards/<id>` (status, verdict, note);
  `POST /api/analyze` (liczy liczniki, zapisuje `latest` w kartach `done` z `metric`, zwraca prompt);
  `GET /api/cart` (tekst „Kopiuj dla agenta”).
- Testy: Kuźnia ma własny odpowiednik `setupTempVault()` (kopia wzorca z `tests/unit/helpers/tempVault.ts` w Monolith)
  i fixture logów `.jsonl` z „kanarkiem” w katalogu projektu `work`. Prawdziwego vaulta i prawdziwych logów testy
  nie dotykają (Kodeks ZAPIS-1).
- Bezpieczeństwo: serwer tylko na `127.0.0.1`, odrzuca obce `Host` i zapisy bez nagłówka `X-Nexus-Client: 1`
  (jak `proxy.ts` w Monolith). Karty to dane z zewnątrz (BEZP-5, BEZP-8): walidacja zod, render jako tekst,
  `touches` bez ścieżek. BEZP-2 i BEZP-10 nie dotyczą, bo aplikacja nie woła modelu.

## Decyzje moje (do sprawdzenia przez użytkownika)

- Cztery sekcje jako filtr po polu `section`; bez widoku Priority.
- Stała lista trzech liczników zamiast dowolnych metryk z karty; okno stałe 7 dni.
- Karty z pamięci Claude Code tworzy sesja, aplikacja nie czyta plików pamięci (mogą mieć dane prywatne).
- Katalog bez wpisu w rejestrze też jest pomijany (bezpieczniejszy domyślny wybór).
- Limit: **pierwsza analiza bez limitu** (nie ograniczamy pierwszego przeglądu). Każda kolejna prosi o najwyżej **10** nowych kart
  (stała w szablonie). Aplikacja wie, że to pierwszy raz, gdy w `Vault/Kuznia/cards/` nie ma jeszcze żadnej karty.

## Otwarte pytania

1. Czy Kuźnia dostaje własny wpis w `_registry.yaml` (id `kuznia`, `owner: personal`) i kartę projektu w vaulcie NEXUS?
   To zapis poza tym repo, za osobną zgodą; decyzja przy planie.
2. Repo lokalne, ale `CLAUDE.md` Kuźni, hooki i CI: ile z tego w etapie 1. Zakres ustala plan.

## Weryfikacja sukcesu

Etap 1 jest gotowy, gdy (testy na fixture i tymczasowym vaulcie, chyba że napisano inaczej):
(a) prompt z „Analizuj” nie zawiera żadnego fragmentu z fixture projektu `work` (kanarek) ani nazwy projektu;
(b) karta z pliku pokazuje się, a błędna jest zgłoszona z nazwą pliku;
(c) zmiana statusu, notatki lub werdyktu zmienia dokładnie jeden plik; „Analizuj” zmienia tylko `latest` kart `done`;
(d) każdy z trzech liczników daje oczekiwane wartości i mianowniki na zamrożonym fixture `.jsonl`
(ręczna kontrola na żywych logach, np. okolice 90 dla `msg_push_pr_merge`, nie jest testem);
(e) `verdict` zapisuje wyłącznie `PATCH` z kliknięcia; „Analizuj” go nigdy nie zmienia (test); zapis bez nagłówka
klienta i z obcym `Host` jest odrzucony (test);
(f) wpis w `apps.yaml` otwiera Kuźnię w zakładce Monolith i przycisk „Uruchom” ją startuje (sprawdzenie ręczne w przeglądarce).
