# CLAUDE.md

**Najpierw przeczytaj kartę projektu** `../NEXUS/Vault/Projects/monolith/index.md` (ścieżka od głównego katalogu repo;
z worktree: `~/projects/Brain_7224/NEXUS/Vault/Projects/monolith/index.md`): po co i dlaczego, stack, architektura,
komendy i główna gałąź, zmienne środowiskowe, pułapki. Czytaj ją przed pracą nad projektem, także gdy zaczyna ją
globalny skill, zamiast zgadywać te fakty z plików. Komendy i główną gałąź bierz z karty i nie potwierdzaj ich w
`package.json` ani w konfiguracji narzędzi; zajrzyj tam dopiero, gdy komenda zawiedzie, karta czegoś nie podaje albo
zadanie dotyczy tych plików. Podział: fakty o projekcie są tylko w karcie, zasady pracy agenta
tylko w `CLAUDE.md`; zmieniony fakt popraw w karcie, nie kopiuj go tutaj.

Monolith (katalog repo: `Monolith`) wchodzi w skład ekosystemu NEXUS: vault Markdown/YAML w `~/projects/Brain_7224/NEXUS/`
(źródło prawdy o projektach). Kierunek: lokalny asystent pracy,
zob. `docs/superpowers/specs/2026-11-11-asystent-lokalny-nexus-design.md`.
Kod projektów wolno tylko czytać; zapisy aplikacji idą wyłącznie do `Vault/`.
Testy i próbne zapisy (POST, skrypty, eksperymenty) idą do jednorazowej kopii vaulta z `setupTempVault()` (`tests/unit/helpers/tempVault.ts`), nigdy do prawdziwego (Kodeks ZAPIS-1).
**Kodeks** (`../NEXUS/Vault/Knowledge/kodeks.md`): żadnej zmiany bez wyraźnej zgody użytkownika po przeczytaniu pełnego brzmienia
(reguła 4 zakazów w `../NEXUS/CLAUDE.md`); propozycje pomocników to nie zgoda.
Kod, który woła model (LLM) lub daje mu narzędzia, podlega sekcji 6 Kodeksu (BEZP-1..10); przy takim PR odhacz checklistę BEZP w opisie.
Formaty plików vaulta (kalendarz, zadania, notatki, tagi…), to, jak agent ma dodawać wydarzenia kalendarza przez API, oraz przepis dodawania i zamykania bugów (`bugs.md`, skill `bug-projektu`):
`docs/nexus-vault-formaty-yaml.md`; czytaj ten plik zamiast wnioskować format z kodu.
Pytania o bazę wiedzy (narzędzia, technologie): zacznij od `../NEXUS/Vault/Knowledge/_index.md` (kolumna „Opis”), grep w treści wpisów dopiero potem.
Nowe skille i zmiany istniejących skilli robię skillem `skill-creator` (Anthropic): krótko, z uzasadnieniem zamiast wielkich liter.

## Aplikacje poza Monolith

Kuźnia, Design OS i inne podaplikacje to osobne repozytoria, nie część `src/` tego repo. Gdy zadanie dotyczy takiej aplikacji, najpierw `local_path` z `../NEXUS/Vault/Projects/_registry.yaml`, dopiero potem szukanie kodu. Nie pisz „nie ma tego w kodzie”, dopóki nie sprawdzisz rejestru.

## Uruchamianie z pulpitu

Ikona „Monolith” (port 3101, worktree `Monolith-prod`) to wersja z `main`: zmiana kodu trafia do niej dopiero po merge'u. Szczegóły: karta projektu i `scripts/prod/CLAUDE.md`.

## Struktura kodu

Kod domeny leży w `contexts/bc_<nazwa>/` (ADR-021, spec `docs/superpowers/specs/2026-11-12-struktura-kontekstow-design.md`).
Każdy kontekst ma te same pięć plików (plik urósł → folder o tej samej nazwie z `index.ts`):

- `router.ts`: handlery HTTP (parsowanie przez `schemas`, wywołanie `services`, mapowanie model → DTO, `handleServiceError`);
- `schemas.ts`: zod wejścia, typy DTO, mapery model → DTO; bezpieczny dla klienta (UI wolno importować tylko ten plik);
- `models.ts`: typy wewnętrzne domeny;
- `services.ts`: reguły domeny; jedyne miejsce, które woła inny kontekst (i to tylko jego `services`);
- `repositories.ts`: jedyny dostęp do vaulta (`lib/nexus`), mapowanie plik ↔ model.

Kierunek: `app/api/**/route.ts` (tylko re-eksport handlera) → `router` → `services` → `repositories` → `lib/nexus`.
Inny kontekst woła tylko `services`; UI (`src/**`) importuje z kontekstu tylko `schemas`.
Infrastruktura wspólna (`lib/*`) i jedyne miejsca, gdzie wolno `fs` i `child_process`: karta projektu § Architektura.
Test `tests/unit/architecture.static.test.ts` pilnuje reguł 1–7 oraz warstwy plikowej (bez listy wyjątków); **zmiany testu zawsze osobnym commitem,
nigdy razem z kodem**, a pękający test naprawia się kodem, nie testem.

## Projektowanie nowej funkcji (spec przed kodem)

Dotyczy skilli `brainstorming` i `writing-plans`; zasady z `docs/projektowanie-nowej-funkcji.md` mają pierwszeństwo nad ich domyślnym przebiegiem;
czytaj ten plik przed pisaniem specu lub planu. Z użytkownikiem rozmawiam i specy piszę po polsku (nazwy plików też).

## Współpraca wielu agentów (herdr-core / `hc`)

Trzy agenty działają w terminalach tego samego workspace `hc` („Brain_7224"):

| Rola                 | Agent                   | Zadania                                                               |
| -------------------- | ----------------------- | --------------------------------------------------------------------- |
| **Główny wykonawca** | Claude Code             | planowanie, implementacja, decyzje, commity, końcowa odpowiedzialność |
| Pomocnik             | `agy` (Antigravity)     | wyszukiwanie i pytania o kod (tylko odczyt), review, doradztwo        |
| Pomocnik             | `cursor` (Cursor Agent) | testy / lint / build z podsumowaniem, drobne edycje (`--role task`)   |

**Jak zlecać** (`scripts/ask-helper.sh`, tier, `--fresh`/`--keep`, kody wyjścia, `--collect`, terminale, checklisty
promptu i sprawdzenia wyniku, zgody na zatwierdzanie poleceń pomocników): skill `pomocnicy-hc`; wczytaj go przed
każdym zleceniem pomocnikowi i zanim zatwierdzisz polecenie pomocnika, który czeka na zgodę.

### Ekonomia tokenów i pisanie planów

Pełne zasady: `docs/agent-ekonomia-i-plany.md` (delegowanie, wybór modelu i `/effort`, pisanie planów); czytaj ten plik przed delegowaniem pomocnikowi i przed pisaniem planu.
Modelu Claude Code ani poziomu `/effort` nie zmieniam sam: gdy zadanie wymaga innego, mówię o tym użytkownikowi, a on przełącza.
Przed pisaniem kodu (implementacja kroku planu, poprawka po znalezieniu przyczyny) przejdź skill `minimalny-kod`: najpierw użyj istniejącego kodu lub usuń, dopiero potem dopisuj.

### Czego nie delegować i co sprawdzić przed końcem

- **Nie deleguj:** projektowania architektury, zmian w auth/uprawnieniach/zapisie danych, commitów i pushy,
  kasowania czegokolwiek, decyzji produktowych. Nie zlecaj dwóm agentom edycji tych samych plików równolegle.
- Po `--role task` zawsze sprawdź wynik (`git diff`, testy) przed uznaniem za zrobione.
- Przed końcem zadania sprawdź, czy któryś pomocnik nie czeka na zgodę (`scripts/helpers.sh status`, `hc read`): przeczytaj prośbę,
  zatwierdź lub odrzuć według zgód ze skilla `pomocnicy-hc`, a nieaktualną anuluj. Pomocnik nie może zostać z wiszącym promptem.
- Przed poprawką, zleceniem (WO, bug) lub pushem sprawdź, czy zmiana nie jest już na `origin/main` i czy PR nie jest scalony
  (`git fetch origin main`, `git log origin/main`, `gh pr view`); zaraportuj w paru zdaniach i dopiero wtedy działaj.

## Czekanie na CI

Po pushu PR-a **nie czekam na CI**, dopóki użytkownik o to nie poprosi (czekanie to strata jego czasu); dowodem jest lokalny `/verify`.
Na prośbę czekam jednym poleceniem `scripts/ci-wait.sh [numer-PR]` (wypisuje `zielone` albo `nieudane: <kroki>`), nie sprawdzam ręcznie `gh pr checks`.
PR tylko z dokumentacją (`*.md`, `docs/**`, `.claude/**`) celowo nie uruchamia CI: skrypt odpowie „brak testów CI”.
