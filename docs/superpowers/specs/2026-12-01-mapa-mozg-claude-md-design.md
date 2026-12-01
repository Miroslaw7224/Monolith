# Mapa: mózg (globalny CLAUDE.md) w środku mapy 2D

Data: 2026-12-01. Gałąź: `feat/mapa-mozg`. Kontekst: `bc_map` (+ odczyt w `bc_projects`), UI `src/features/map/orb/`.
Powiązane: spec nowej mapy `2026-11-30-mapa-orb-design.md` (O4, O6), spec pierścienia Skille `2026-11-30-mapa-skille-design.md` (S4, S8, S10).

## 1. Cel

Claude Code ma działać jako jeden „mózg” dla wszystkich projektów: globalny `CLAUDE.md` to router, który wskazuje projekty,
skille i pliki. Mapa 2D pokazuje ten router jako węzeł w środku z łukami do wszystkiego, co wskazuje, żeby było widać,
czy router jest kompletny i co z niego wynika.

Etap 1 (ten spec): sam mózg i jego bezpośrednie linki. Później (§6): `CLAUDE.md` projektów jako podroutery, łańcuch
mózg → obszary.

## 2. Decyzje

| ID  | Temat              | Decyzja                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Plik mózgu         | Prawdziwy plik: `NEXUS/CLAUDE.global.md` (korzeń repo NEXUS, poza `Vault/`, wersjonowany i pushowany przez auto-sync; repo prywatne). `~/.claude/CLAUDE.md` jest symlinkiem do niego. Korzeń, nie podkatalog: `O_NOFOLLOW` chroni tylko ostatni segment ścieżki, więc podkatalog (`claude/CLAUDE.md`) dałby lukę symlinkową na katalogu. Claude Code nie wczytuje sam pliku o tej nazwie, więc nie miesza się z `NEXUS/CLAUDE.md`.                                                                                                                                                                                                                                                                                                                                                                                                           |
| B2  | Odczyt             | Aplikacja nie czyta `~/.claude` i nie podąża za symlinkiem. Czyta plik z repo projektu `nexus` z rejestru (`NEXUS_PROJECT_ID = "nexus"`) drogą jak dziś `CLAUDE.md` projektów: `resolveRepoPath(entry.localPath)` + `readRepoFile(repo, "CLAUDE.global.md")` (`O_NOFOLLOW`, `fstat`, 64 KB). `RepoFileName` = `"CLAUDE.md" \| "CLAUDE.global.md"` (stałe, nigdy wejście użytkownika).                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| B3  | Właściciel odczytu | `bc_projects` (właściciel dostępu do repozytoriów): `repositories` dostaje odczyt pliku o nazwie z `RepoFileName`, `services` eksportuje `readBrainFile(): { ok: true; text: string } \| { ok: false; reason: "missing" \| "unsafe" }`. Brak projektu `nexus` w rejestrze albo repo nie do rozwiązania = `missing`. `bc_map/services` woła tylko `bc_projects/services`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| B4  | Ekstrakcja         | Czysta funkcja w `bc_map/services` (plik urośnie → folder `services/` z `index.ts` i `brain.ts`). Kandydaci: fragmenty w pojedynczych backtickach i cele linków markdown `[..](..)`. Pomijane: bloki ` ``` `, URL-e (`^[a-z][a-z0-9+.-]*:`), kotwice `#…`, fragmenty z `<`, `>`, `{`, `}`, `\|`. Fragment ze spacją (polecenie): bierze się tylko pierwszy token i tylko gdy jest ścieżką; zakazane znaki sprawdza się dopiero w tym tokenie (inaczej `ask-helper.sh … <agy                                                                                                                                                                                                                                                                                                                                                                  | cursor>`nie wskazałby projektu, wbrew tabeli §4) (zaczyna się od`~/`, `./`, `../`albo`/`i ma dalszy`/`). Wiodący `/` pojedynczego słowa jest zdejmowany przy sprawdzaniu skilla (`/segreguj-inbox`). |
| B5  | Normalizacja       | `~` rozwijane przez istniejące `expandHome` (home jako parametr funkcji, dla testów). Ścieżka pod `<local_path nexus>/Vault/` traci ten prefiks (i `.md`) przed regułą notatki. Dopasowanie projektu: najdłuższy prefiks `local_path` na granicy `/` (jak `resolveAgentProject`). Ścieżki względne (`AGENTS.md`, `.cursor/rules/…`) nie są rozwiązywane: dotyczą bieżącego projektu sesji.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| B6  | Klasyfikacja       | Pierwsza pasująca reguła: (a) `note`: ścieżka (po B5) albo `Vault/…` będąca węzłem mapy; (b) `project`: ścieżka Vault `Projects/<id>/…` niebędąca węzłem (→ `<id>`), ścieżka pod `local_path` projektu z rejestru albo cały fragment równy id projektu; (c) `skill`: slug skilla z Arsenału → `groupId` jego kategorii; (d) `leaf`: inna ścieżka (zawiera `/` albo kończy się `.md`, `.mdc`, `.sh`, `.py`, `.json`, `.yaml`, `.yml`), etykieta = nazwa pliku; (e) reszta pomijana. Pliki robocze projektów wyłączone z mapy (`PROJECT_WORK_FILES`, np. `Projects/monolith/tasks.md`) i pliki `_*`/`dashboard.md` nie są węzłami, więc wpadają w (b) lub (d) zgodnie z regułami. Duplikaty raz, kolejność pierwszego wystąpienia; najwyżej 24 liście (`BRAIN_MAX_LEAVES`).                                                                    |
| B7  | DTO                | `MapGraph.brain?: { path: "NEXUS/CLAUDE.global.md"; links: BrainLink[] } \| null`, gdzie `BrainLink = { kind: "project"; id } \| { kind: "skill"; slug; groupId } \| { kind: "note"; id } \| { kind: "leaf"; label }`. `path` to stała etykieta, nigdy ścieżka z `$HOME`. W schemacie `.nullable().optional()` (stare fixtury bez pola przechodzą). Treść pliku nie jedzie w grafie (S10).                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| B8  | Treść              | `GET /api/map/brain` → `{ body: string }`; `missing` i `unsafe` → 404 z komunikatem bez ścieżki dyskowej. `app/api/map/brain/route.ts` tylko re-eksportuje handler z `bc_map/router`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| B9  | Błędy grafu        | `missing` → `brain: null` + ostrzeżenie „Mapa: brak NEXUS/CLAUDE.global.md (węzeł mózgu ukryty)”; `unsafe` → `brain: null` + „Mapa: NEXUS/CLAUDE.global.md pominięty (niebezpieczny plik)”. Wyjątek przy odczycie lub parsowaniu → jak `unsafe`. Reszta grafu bez zmian (jak S8).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| B10 | Prywatność         | Link do projektu `owner: work` mówi tylko, że mózg go wskazuje (jak S10). Treść pliku to reguły użytkownika, pokazywane lokalnie. Nic nie trafia do Vaulta ani do sieci; aplikacja nic nie zapisuje.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| B11 | Węzeł              | Tylko 2D. Ikona „CLAUDE.md” w (0,0) jako element DOM w nowej nakładce `BrainOverlay` (nie w `labels`: `ClusterLabels.dispose` robi `replaceChildren`, warstwa ma `pointer-events: none`). Pozycja co klatkę przez `scene.project()`; klikalna tylko ikona (`pointer-events: auto`, przycisk z `aria-label`), scroll i przeciąganie przechodzą do płótna. Widoczna dopiero, gdy morfologia skończy się w 2D (`uMix` ≈ 1), nie według stanu Reacta. Brak przy `brain` = `null`/`undefined`. Wygląd (2026-12-01, wg wzoru użytkownika): ciemny krąg z glifem i pomarańczowym pierścieniem (`#D97757`), cienki zewnętrzny okrąg z czterema kreskami, podpis „CLAUDE.MD” wersalikami pod ikoną; `z-index` nad etykietami skupisk. Zmiana 2026-12-01: bez pierścienia z kreskami; w Rings ikona skaluje się z mapą (P14 specu pierścienia skilli). |
| B12 | Pusty rdzeń        | Gdy `brain` istnieje, `pack2d` i `force2d` zostawiają w środku pusty okrąg o promieniu `BRAIN_CORE = 0,28·r`: żaden bąbel ani punkt nie leży bliżej (0,0). Bez `brain` układ identyczny jak dziś. Zaakceptowane przez użytkownika jako widoczna zmiana wyglądu; 0,28 (zamiast pierwotnych 0,15) zatwierdzone 2026-12-01, żeby ikona i liście mieściły się w pustym środku. Rings: środek dopasowany do skilli (P6–P7 w `2026-12-01-mapa-pierscien-skilli-2d-design.md`).                                                                                                                                                                                                                                                                                                                                                                     |
| B13 | Liście             | Punkty DOM na okręgu wokół ikony, promień w pikselach `max(0,22·r·pxPerUnit, 72 px)` (poza ikoną), równo po łuku z wolnym klinem 80° na dole na podpis; podpis liścia po zewnętrznej stronie okręgu. Krótkie, słabe linie od ikony w SVG tej samej nakładki. Podpisy (nazwa pliku) tylko w stanie zaznaczenia. Liście nie są klikalne. Zmiana 2026-12-01: bez kresek, kropki i podpisy tylko po kliknięciu ikony (P15 specu pierścienia skilli).                                                                                                                                                                                                                                                                                                                                                                                             |
| B14 | Łuki               | Klasa `Arcs`. Do heksu projektu i heksu kategorii skilli (pozycja z `worldPosition`) oraz do punktu notatki (kolor kategorii). Nowa czysta funkcja `arcControlCenter(target)` dla łuków ze środka (`arcControlSphere` z (0,0,0) daje NaN, a w 2D kształtem steruje `ctrl2`). Jasność łuków mózgu `BRAIN_ARC_BRIGHTNESS = 0,6` (blending addytywny przepaliłby środek).                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| B15 | Fokus              | Jeden stan fokusu zamiast osobnych `setFocus`/`setFocusHex`: `Focus = none \| note(index) \| hex(id, ring) \| brain`, w czystym reduktorze `orb/focus.ts` (testowalny bez WebGL). Pinowany fokus (`note` z panelu, `brain`) wraca po zjechaniu kursorem z innego elementu. `OrbScene.updateArcs` obsługuje `brain`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| B16 | Zaznaczenie        | Hover ikony = łuki chwilowo. Klik = `brain` pinowany: łuki na stałe; `computeDim(clusterOf, isolated, hits, keep?)` z nowym opcjonalnym `keep: Set<number> \| null` (wskazane notatki jasne, reszta `DIMMED`); czyści izolację kategorii i pole wyszukiwania (`SearchBox` dostaje reset zapytania); `scene.fit()`, żeby heksy na 1,15·r były widoczne.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| B17 | Wyjście            | Ponowny klik ikony, Esc, klik w puste tło, klik bąbla (w Circle zamyka mózg zamiast izolować w tle), wybór innego celu (notatka, heks, chip).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| B18 | Panel              | `PanelTarget` += `{ kind: "brain" }` z własną gałęzią w `NotePanel` (dziś nieznany rodzaj wpada w `else` = lista skilli). Nagłówek „CLAUDE.md · mózg”, etykieta `NEXUS/CLAUDE.global.md`; sekcje Projekty (chip → panel projektu), Skille (nazwa → panel `skillGroup`), Notatki (→ panel notatki), Pliki (tekst); puste sekcje ukryte; bez linków: „Mózg nie wskazuje jeszcze projektów, skilli ani notatek.”; przycisk „Podgląd” → `PreviewModal` z `load` = `GET /api/map/brain`. Teksty w słowniku PL/EN.                                                                                                                                                                                                                                                                                                                                 |

## 3. Architektura

### 3.1 Przygotowanie (przed kodem, z użytkownikiem)

1. Przenieść obecny `~/.claude/CLAUDE.md` do `NEXUS/CLAUDE.global.md` (treść bez zmian), commit + push NEXUS.
2. `ln -s ~/projects/Brain_7224/NEXUS/CLAUDE.global.md ~/.claude/CLAUDE.md`; sprawdzić, że nowa sesja Claude Code nadal
   wczytuje reguły globalne.

Zmienia `~/.claude`, więc robione jawnie, za zgodą użytkownika.

### 3.2 Backend

- `lib/git/repo-file.ts`: `RepoFileName` += `"CLAUDE.global.md"`; komentarz „jedyny plik” → lista dozwolonych nazw.
- `contexts/bc_projects/repositories`: odczyt pliku repo z nazwą `RepoFileName` jako parametrem (bez osobnej funkcji obok
  obecnego odczytu `CLAUDE.md`).
- `contexts/bc_projects/services`: `readBrainFile()` (B3), `NEXUS_PROJECT_ID`.
- `contexts/bc_map/models.ts`: `BrainLink`, `MapBrain`, `BRAIN_MAX_LEAVES`, `BRAIN_PATH_LABEL`.
- `contexts/bc_map/services`: `extractBrainLinks(text, ctx)` (B4–B6; `ctx` = home, projekty z `local_path`, ścieżka Vault
  nexus, zbiór id węzłów mapy, mapa slug → groupId); `getGraph()` składa `brain` (B9); `getBrainBody()` dla B8.
- `contexts/bc_map/schemas.ts`: `BrainLinkDtoSchema`, `MapBrainDtoSchema`, `MapGraphDtoSchema.brain` (`.nullable().optional()`),
  `MapBrainBodyDtoSchema`.
- `contexts/bc_map/router.ts`: handler `GET` treści; `app/api/map/brain/route.ts` re-eksport.

### 3.3 UI `src/features/map/orb/`

- `focus.ts` (nowy): reduktor B15.
- `BrainOverlay.tsx` (nowy): ikona, liście, linie SVG (B11, B13).
- `layouts/pack2d.ts`, `layouts/force2d.ts`: opcja rdzenia (B12).
- `dim.ts`: parametr `keep` (B16).
- `scene/arcs.ts`: `arcControlCenter` (B14); `scene/OrbScene.ts`: fokus `brain`, łuki mózgu, sygnał końca morfologii.
- `NotePanel.tsx`, `PreviewModal` (użycie), `SearchBox.tsx` (reset), `KnowledgeMap.tsx` (spięcie stanu), `mockGraph.ts`
  (opcjonalny `brain`), słownik PL/EN.

## 4. Testy

Vitest, TDD (czerwony test przed kodem). WebGL nie działa w jsdom: testowana jest czysta logika (reduktor, matematyka
łuków, układy) i React z zamockowaną sceną.

**`tests/unit/contexts/bc_map/brain.test.ts`** (`extractBrainLinks`):

| Wejście                                                                                        | Wynik                                                         |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `` `~/projects/Brain_7224/NEXUS/Vault/Knowledge/kodeks.md` `` (węzeł mapy)                     | `note: Knowledge/kodeks` (nie `project: nexus`)               |
| `` `~/projects/Brain_7224/Monolith/scripts/ask-helper.sh [--role advice] <agy>` ``             | `project: monolith`                                           |
| `` `pomocnicy-hc` ``, `` `/segreguj-inbox` ``                                                  | `skill` z `groupId` kategorii                                 |
| `` `cg` `` jako cały fragment / „cg” w zdaniu                                                  | `project: cg` / nic                                           |
| `` `~/.gemini/AGENTS.md` ``, `` `.cursor/rules/hc-gotowe.mdc` ``                               | `leaf` `AGENTS.md`, `hc-gotowe.mdc`                           |
| `` `~/projects/Brain_7224/NEXUS/Vault/Projects/monolith/tasks.md` `` (plik roboczy, nie węzeł) | `project: monolith` (folder projektu w Vault, nie repo NEXUS) |
| `` `Vault/_index.md` ``                                                                        | `leaf` `_index.md`                                            |
| link do projektu `owner: work`                                                                 | `project: cg` (bez dodatkowych pól)                           |
| `` `<rola>-<projekt>` ``, `` `hc send` ``, `https://x.com/a`, `#sekcja`                        | pominięte                                                     |
| ścieżka w bloku ` ``` `                                                                        | pominięta                                                     |
| ten sam cel dwa razy                                                                           | jeden link, kolejność pierwszego wystąpienia                  |
| 30 różnych ścieżek spoza mapy                                                                  | 24 liście                                                     |

**Backend, pozostałe:**

- `services`: `getGraph()` z `readBrainFile` = `missing` / `unsafe` / wyjątek → `brain: null` i odpowiednie ostrzeżenie,
  reszta grafu równa grafowi bez mózgu (wzór `skills-error.test.ts`); dane rejestru z wpisem `nexus` i katalogiem repo
  z plikiem (rozszerzenie fixtury rejestru z `tests/unit/boundaries/`).
- `bc_projects`: brak projektu `nexus` → `missing`, bez wyjątku.
- `tests/unit/lib/git/repo-file.test.ts`: `"CLAUDE.global.md"` czytany; symlink pod tą nazwą → `unsafe`.
- `router.test.ts`: `GET /api/map/brain` → 200 `{ body }`; `missing` i `unsafe` → 404, treść błędu bez ścieżki dyskowej.
- `schemas.test.ts`: graf bez `brain` przechodzi; `brain.path` stały, bez `$HOME`.

**UI:**

- `pack2d.test.ts`, `force2d.test.ts`: osobne `describe` z `brain` i bez; z rdzeniem nic bliżej niż 0,15·r od (0,0),
  także dla `n = 0`; bez rdzenia wynik identyczny jak dziś (domyślny `makeMockGraph` bez `brain`, więc obecne testy bez zmian).
- `dim` (dziś w `search.test.ts`): `keep` jasne 1, reszta 0,15; `keep` pominięte = zachowanie jak dziś.
- `arcs.test.ts`: `arcControlCenter` do heksu na 1,15·r daje skończone współrzędne.
- `focus.test.ts`: `brain` → hover heksu → zjechanie → `brain`; klik tła / Esc / izolacja / chip → `none`; klik bąbla
  przy `brain` → `none`; klik ikony przy `brain` → `none`.
- `NotePanel.test.tsx`: gałąź `brain` (sekcje, puste ukryte, komunikat bez linków, „Podgląd” woła `load`); wersja EN
  przez `i18n.changeLanguage("en")` w tym samym pliku.
- `BrainOverlay.test.tsx` (scena zamockowana): `brain: null` → nic; ikona ukryta przed końcem morfologii; podpisy liści
  tylko w zaznaczeniu.
- `mockGraph.test.ts`, `schemas.test.ts`, `router.test.ts`: dopasowanie do opcjonalnego `brain`.

**E2E** (`tests/e2e/map-orb.spec.ts`): `?mapMock=1000` z `brain` w mocku + `page.route("**/api/map/brain", …)`;
scenariusz: 2D → klik ikony → panel „CLAUDE.md · mózg” → Esc zamyka. (`setupTempVault()` to narzędzie Vitesta, a serwer
e2e jest współdzielony, więc nie jest tu używane.)

**Weryfikacja:** `/verify` (tsc, vitest, lint) przez cursora; potem ręczny przegląd w przeglądarce na 3100 (2D: ikona,
pusty rdzeń, hover, klik, panel, Podgląd, Esc; 3D: brak ikony).

## 5. Ryzyka

- Router (globalny `CLAUDE.md`) jest dziś krótki: na mapie będą głównie liście, dopóki nie stanie się routerem (osobne
  zadanie z audytu `doctor-plus`).
- Klasyfikacja jest heurystyczna; fałszywe trafienia ograniczają reguły B4 i testy z prawdziwymi fragmentami pliku.
- `OrbScene.ts` (675 linii) rośnie; jeśli przekroczy rozsądny rozmiar, logika łuków mózgu idzie do `scene/brainArcs.ts`.

## 6. Poza zakresem (później)

- `CLAUDE.md` projektów jako podroutery w heksach (łańcuch mózg → projekt → skille/pliki).
- Połączenie mózgu z obszarami jak na zrzucie z filmu (Business, Content… → projekty, kategorie skilli, Wiedza).
- Węzeł mózgu w 3D.
- Edycja pliku mózgu z aplikacji.
