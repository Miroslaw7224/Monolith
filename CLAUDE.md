# CLAUDE.md

**Najpierw przeczytaj kartę projektu** `../NEXUS/Vault/Projects/monolith/index.md` (ścieżka od głównego katalogu repo;
z worktree: `~/projects/Brain_7224/NEXUS/Vault/Projects/monolith/index.md`): po co i dlaczego, stack, architektura,
komendy i główna gałąź, zmienne środowiskowe, pułapki. Czytaj ją przed pracą nad projektem, także gdy zaczyna ją
globalny skill, zamiast zgadywać te fakty z plików. Komendy i główną gałąź bierz z karty i nie potwierdzaj ich w
`package.json` ani w konfiguracji narzędzi; zajrzyj tam dopiero, gdy komenda zawiedzie, karta czegoś nie podaje albo
zadanie dotyczy tych plików. Podział: fakty o projekcie są tylko w karcie, zasady pracy agenta
tylko w `CLAUDE.md`; zmieniony fakt popraw w karcie, nie kopiuj go tutaj.

Monolith (dawniej Second Brain; katalog repo: `Monolith`) wchodzi w skład ekosystemu NEXUS: vault Markdown/YAML w `~/projects/Brain_7224/NEXUS/`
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

## Uruchamianie z pulpitu

Ikona „Monolith" (Windows) startuje wersję produkcyjną `main` z osobnego worktree `~/projects/Brain_7224/Monolith-prod`
na porcie 3101; `npm run dev` (3100) działa niezależnie. Skrypty: `scripts/prod/` (instalacja: `bash scripts/prod/setup-prod.sh`
z głównego katalogu po merge'u do `main`). Zmiana kodu trafia do ikony po merge'u do `main` (szczegóły: `scripts/prod/CLAUDE.md`).
Spec: `docs/superpowers/specs/2026-11-16-aplikacja-desktopowa-skrot-design.md`.

## Struktura kodu

Kod domeny leży w `contexts/bc_<nazwa>/` (ADR-021, spec `docs/superpowers/specs/2026-11-12-struktura-kontekstow-design.md`).
Każdy kontekst ma te same pięć plików (plik urósł → folder o tej samej nazwie z `index.ts`):

- `router.ts`: handlery HTTP (parsowanie przez `schemas`, wywołanie `services`, mapowanie model → DTO, `handleServiceError`);
- `schemas.ts`: zod wejścia, typy DTO, mapery model → DTO; bezpieczny dla klienta (UI wolno importować tylko ten plik);
- `models.ts`: typy wewnętrzne domeny;
- `services.ts`: reguły domeny; jedyne miejsce, które woła inny kontekst (i to tylko jego `services`);
- `repositories.ts`: jedyny dostęp do vaulta (`lib/nexus`), mapowanie plik ↔ model.

Kierunek: `app/api/**/route.ts` (tylko re-eksport handlera) → `router` → `services` → `repositories` → `lib/nexus`.
Infrastruktura wspólna: `lib/nexus/`, `lib/git/` (odczyt repozytoriów projektów: walidacja ścieżki, git z białej listy, `CLAUDE.md`; `fs` i `child_process` tylko tu, nie w `repositories`), `lib/github/` (otwarte prośby o review przez `gh`, tylko odczyt; `child_process` tylko tu), `lib/ports/` (porty TCP LISTEN z WSL przez `ss` i z Windows przez PowerShell, tylko odczyt; `child_process` i `fs` tylko tu), `lib/http/`, `lib/schema/`, `lib/errors.ts`. UI (`src/**`) importuje z kontekstu tylko `schemas`.
Test `tests/unit/architecture.static.test.ts` pilnuje reguł 1–7 oraz warstwy plikowej (bez listy wyjątków); **zmiany testu zawsze osobnym commitem,
nigdy razem z kodem**, a pękający test naprawia się kodem, nie testem. Starej warstwy (`services/`, `types/`, `lib/validation/`,
`lib/nexus/repos/`, `lib/firestore-db.ts`) już nie ma; test pilnuje, żeby nie wróciła.

## Projektowanie nowej funkcji (spec przed kodem)

Dotyczy skilli `brainstorming` i `writing-plans`; te reguły mają pierwszeństwo nad ich domyślnym przebiegiem.

- Z użytkownikiem rozmawiam i specy piszę po polsku (nazwy plików też): `docs/superpowers/specs/RRRR-MM-DD-<temat>-design.md`;
  plany w `docs/superpowers/plans/`. Makiety kart UI: `docs/mockups/karty/cards/` (zaglądam tam najpierw).
- Projekt, który coś zapisuje, mówi, co i gdzie trafia do vaulta; przy `Work/` lub `owner: work` potrzebna jest
  jawna decyzja o prywatności.
- Projekt wskazuje kontekst `bc_*`, pięć plików, których dotyka, oraz nowe DTO i trasy. Zmiany w teście architektury
  to osobny commit (zob. „Struktura kodu”).
- Zbyt duża zmiana na jeden spec: dzielę na etapy („etap 1-1”, „etap 1-2”, po jednym kontekście lub karcie),
  każdy etap ma własny spec → plan → wdrożenie.
- Przy wyborze podejścia, gdy dwa są równie dobre lub biblioteka jest niepewna, wolno poprosić pomocnika o drugą
  opinię (`--role advice`); większy spec recenzuje pomocnik, nie podagent Claude.

## Współpraca wielu agentów (herdr-core / `hc`)

Trzy agenty działają w terminalach tego samego workspace `hc` („Brain_7224"):

| Rola                 | Agent                   | Zadania                                                               |
| -------------------- | ----------------------- | --------------------------------------------------------------------- |
| **Główny wykonawca** | Claude Code             | planowanie, implementacja, decyzje, commity, końcowa odpowiedzialność |
| Pomocnik             | `agy` (Antigravity)     | wyszukiwanie i pytania o kod (tylko odczyt), review, doradztwo        |
| Pomocnik             | `cursor` (Cursor Agent) | testy / lint / build z podsumowaniem, drobne edycje (`--role task`)   |

**Jak zlecać** (`scripts/ask-helper.sh`, tier, `--fresh`/`--keep`, kody wyjścia, `--collect`, terminale, checklisty
promptu i sprawdzenia wyniku): skill `pomocnicy-hc`; wczytaj go przed każdym zleceniem pomocnikowi.
Pomocnik jest zawsze nazwanym terminalem `hc` widocznym u użytkownika; `agy -p` / `cursor-agent -p` są zakazane.

### Ekonomia tokenów (zasada nadrzędna przy delegowaniu)

Deleguj to, co zalałoby mój kontekst dużą ilością tekstu, a wraca jako krótki wniosek:

- **Wyszukiwanie i czytanie wielu plików** tylko po to, by coś znaleźć („gdzie jest X", „co używa Y",
  „jak działa moduł Z w skrócie") → `agy`. Sam czytam tylko pliki, które zaraz zmieniam.
- **Testy, lint, typecheck, build** (`npx vitest`, `npx tsc`, `npm run lint`, `npm run build`) → `cursor`
  z prośbą: „przeszło" albo lista `plik:linia + przyczyna`. Pełny output czytam tylko, gdy podsumowanie nie wystarcza.
- **Długie logi i stack trace'y** → pomocnik streszcza przyczynę.
- **Review diffa** → pomocnik zamiast moich podagentów (podagenci zużywają tokeny Claude).
- **Mechaniczne edycje w wielu plikach** → `cursor --role task`; potem sprawdzam `git diff --stat` i testy.

Nie deleguj drobnych pytań, które sprawdzę jednym `grep`/`Read`: prompt + odpowiedź kosztują więcej.

Claude Code: domyślnie Sonnet 5.5, Opus 5.5 tylko do architektury, trudnych bugów i dużych zmian bez jasnego planu.
Modelu Claude Code nie zmieniam sam: gdy zadanie wymaga Opusa (albo wystarczy Sonnet, a działa Opus),
mówię o tym użytkownikowi, a on przełącza `/model`.

### Pisanie planów (zakaz budowania kodu „na próbę")

Plan (`docs/superpowers/plans/`) piszę z samego rozumowania i odczytu istniejącego kodu. **Nie buduję kodu
ani środowiska testowego (scratch projekt, instalacja pakietów, uruchamianie testów) po to, by plan napisać**:
to spalanie tokenów, a implementacja i tak powstanie w kroku wykonania, w TDD.

- W planie: ścieżki plików, interfejsy (sygnatury), reguły działania, konkretne przypadki testowe z oczekiwanymi
  wartościami i komendy. Pełny kod tylko dla małych, współdzielonych formatów (np. `lib/nexus/`), i to napisany
  bez uruchamiania.
- Wolno sprawdzić fakty potrzebne do planu jednym `grep`/`Read` (typy rekordów, format zrzutu, wersje pakietów).
  Nie wolno prototypować całych modułów ani fuzzować ich „dla pewności".
- Weryfikacja kodu należy do wykonawcy planu (czerwony test, zielony test), nie do autora planu.

### Zgody na zatwierdzanie poleceń pomocników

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
  Wszystko inne (zapis, `rm`/`mv`/`cp`, przekierowania `>`/`>>`, `tee`, `git add|commit|push|checkout|reset`,
  `npm`/`npx`/`node`/`tsx` poza wymienionymi wyżej, instalacje, sieć, pipe do interpretera) nadal wymaga kliknięcia
  użytkownika: wtedy nie zatwierdzam, tylko go proszę.

### Czego nie delegować i co sprawdzić przed końcem

- **Nie deleguj:** projektowania architektury, zmian w auth/uprawnieniach/zapisie danych, commitów i pushy,
  kasowania czegokolwiek, decyzji produktowych. Nie zlecaj dwóm agentom edycji tych samych plików równolegle.
- Po `--role task` zawsze sprawdź wynik (`git diff`, testy) przed uznaniem za zrobione.
- Przed końcem zadania sprawdź, czy któryś pomocnik nie czeka na zgodę (`scripts/helpers.sh status`, `hc read`): przeczytaj prośbę,
  zatwierdź lub odrzuć według zgód powyżej, a nieaktualną anuluj. Pomocnik nie może zostać z wiszącym promptem.
- Przed poprawką, zleceniem (WO, bug) lub pushem sprawdź, czy zmiana nie jest już na `origin/main` i czy PR nie jest scalony
  (`git fetch origin main`, `git log origin/main`, `gh pr view`); zaraportuj w paru zdaniach i dopiero wtedy działaj.
- Nie deleguj tylko po to, by delegować: proste rzeczy zrób sam. Pomocnik ma sens, gdy daje niezależne spojrzenie
  albo oszczędza mocny model.
