# Karta Mapa: „Orb” 3D i „Map” 2D (redesign mapy wiedzy)

Data: 2026-11-30. Gałąź `feat/mapa-orb`. Rozwija `2026-11-14-karta-mapa-design.md` i `2026-11-14-karta-mapa-skupiska-design.md`.
Powód: obecny globus (Canvas 2D, ~980 krawędzi) wygląda jak „hairball”: krawędzie zasłaniają punkty, skupiska nie tworzą
czytelnych płatów, projekty giną wśród notatek, nie ma trybu 2D. Wzorzec wyglądu: kula ze świecących punktów pogrupowanych
kolorami w klastry, wokół niej orbitujące pierścienie z ikonami; w 2D circle packing otoczony pierścieniem ikon.

## 1. Cel i zakres

Nowy widok mapy (`KnowledgeMap`) w karcie Mapa, włączany przełącznikiem „Nowa mapa (beta)”; stary `Globe` zostaje domyślny,
dopóki nowy nie spełni kryteriów z §9.

Zakres:

1. **3D Orb:** kula z punktów-notatek, kategoria = zwarty płat; pył dekoracyjny; gwiazdy; poświata (fresnel); bloom i winieta; intro.
2. **Pierścienie:** Projekty (heksy), Skille („wkrótce”, przerywany), Narzędzia (ulubione zasoby).
3. **Krawędzie:** domyślnie niewidoczne; po najechaniu/kliknięciu tylko połączenia wskazanego węzła jako łuki z przepływem.
4. **2D Map:** układy Circle (pack) i Force (z klastrowaniem), animowane przejście; pierścień ikon; zoom, pan, „Dopasuj”.
5. **Wspólne UI:** przełącznik `3D Orb | 2D Map`, Motion, wyszukiwarka `/`, legenda z izolacją kategorii, panel notatki.
6. **Morfologia 2D ↔ 3D:** punkty przelatują z kuli na płaszczyznę.
7. **Mock** ~1000 węzłów do strojenia wyglądu i testu wydajności (5000).

**Poza zakresem:** embeddingi/układ semantyczny (osobny spec po tym etapie; wymaga decyzji o usłudze zewnętrznej i przeglądu
BEZP z sekcji 6 Kodeksu), zakładka Timeline (w pasku jako wyłączona „wkrótce”), mapowanie skill → projekt i rozmiar Skille
(odłożone decyzje Mapy), zmiany panelu agentów i radaru blokad, edycja notatek z mapy, ikony pobierane z sieci.

## 2. Co zmienia względem specu skupisk

| Było (specy z 2026-11-14)                         | Jest                                                                       |
| ------------------------------------------------- | -------------------------------------------------------------------------- |
| D3: Canvas 2D bez three.js                        | O1: WebGL przez `three` (instancing, shadery, bloom, morfologia 2D↔3D)     |
| D14: każdy projekt to płat na kuli                | O4: projekt to heks na pierścieniu; jego pliki są w heksie, nie na kuli    |
| D16: grube łuki między skupiskami widoczne zawsze | O6: krawędzie domyślnie ukryte (alfa ≤ 0,03), łuki tylko dla wskazanego    |
| D17: spirala w płacie po liczbie linków           | O5: płat po kategoriach pobocznych, projektach i linkach (bez embeddingów) |

D15 (kategoria = pierwsza wartość `categories:`, < 3 notatek → `inne`) i D18 (rozwiązywanie linków) obowiązują dalej.
Stary `Globe` i jego testy zostają bez zmian do czasu wyłączenia flagi (osobny PR).

## 3. Decyzje

| #   | Decyzja             | Wybór                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O1  | Renderer            | Jeden renderer `three` (bez React Three Fiber) dla 3D i 2D: kamera perspektywiczna dla Orb, ortograficzna dla Map. Postprocessing: biblioteka `postprocessing` (Bloom, Vignette). Ten sam bufor punktów w obu trybach, więc morfologia to interpolacja w shaderze. Pixi odrzucone: drugi renderer i twarde przeładowanie przy 2D↔3D. SSR: `three` i `postprocessing` importują tylko pliki `scene/*`, a `KnowledgeMap` ładuje je przez `next/dynamic` z `ssr: false` (jak dziś `MapView`), więc nic nie dotyka `window` po stronie serwera. `WebGLRenderer` z `antialias: false, stencil: false, depth: true` (wymóg `postprocessing`); wersja `postprocessing` zgodna z jej `peerDependencies` dla zainstalowanego `three`.                                                                  |
| O2  | Zależności          | `three`, `@types/three`, `postprocessing`, `d3-hierarchy`, `@types/d3-hierarchy`. `d3-force` już jest. Wyszukiwanie rozmyte bez biblioteki (§6.3).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| O3  | Włączenie           | Przełącznik „Nowa mapa (beta)” w nagłówku karty Mapa, zapamiętany w `localStorage` (`monolith.map.orb`). Domyślnie wyłączony. Bez osobnej trasy (aplikacja nie ma tras kart). Mock: parametr adresu `?mapMock=1000` (liczba węzłów, 1–5000), czytany przez `KnowledgeMap` z `window.location.search` przy montowaniu i tylko przy włączonej fladze; wtedy graf z `makeMockGraph` zastępuje dane z `/api/map/graph` (które `MapView` i tak pobiera dla starej mapy), a panel notatki nie woła API (fragment z mocka).                                                                                                                                                                                                                                                                          |
| O4  | Projekty            | Każdy projekt z rejestru to heks na pierścieniu Projekty (kolejność alfabetyczna po `id`). Pliki z `Projects/<id>/` (ok. 31) nie są punktami na kuli: rozmiar heksu rośnie z ich liczbą, klik w heks otwiera panel z listą plików i przyciskiem „Otwórz projekt” (`onOpenProject`). Backend bez zmian w tej sprawie: DTO nadal zawiera węzły plików projektów (potrzebne staremu `Globe` i kaflowi `tiles.neurons.projects`); odfiltrowuje je `orb/model.ts` po grupie skupiska `projects` i zachowuje jako listę plików per projekt. Projekt z `owner: work` ma heks z innym obramowaniem (przerywanym) i znaczek „firma”. Uwaga: dziś Career Guide nie ma `owner: work` w rejestrze; dopisanie go to osobna decyzja użytkownika (zmienia też ostrzeżenia paczki kontekstu w `bc_projects`). |
| O5  | Układ kuli          | Na kuli: Wiedza (płaty kategorii) i AI-2030 (własny płat). Płat = czapa sferyczna o powierzchni proporcjonalnej do liczby notatek; środki płatów z relaksacji jak D17 (deterministycznie). Wewnątrz płatu: kolejność punktów z klastrowania aglomeracyjnego po podobieństwie Jaccarda na zbiorze cech notatki = kategorie poboczne ∪ `projects:` ∪ sąsiedzi z linków; kolejność liści drzewa → indeksy spirali Fibonacciego w czapie, więc podobne notatki leżą obok siebie. Promień punktu: `1 − j·0,12`, gdzie `j ∈ [0,1)` to deterministyczny jitter z hasza `id` (głębia, nie skorupka).                                                                                                                                                                                                  |
| O6  | Krawędzie           | Domyślnie warstwa krawędzi wyłączona (opcjonalnie alfa 0,03). Hover/klik węzła: jego krawędzie `link` jako łuki Béziera nad sferą (wysokość łuku ∝ odległość kątowa), animowany przepływ (przesuwany gradient w shaderze). Krawędź `project` = łuk z punktu do heksu projektu na pierścieniu. W 2D: łuki z bąbla do heksu przy hoverze. Pierścienie w 2D to płaskie okręgi wokół układu: promień `R₂ = 1,15·r` (Projekty), `1,28·r` (Skille, przerywany), `1,40·r` (Narzędzia), gdzie `r` = promień korzenia `pack2d` (dla Force: promień okręgu opisanego na punktach); heksy rozłożone równomiernie po kącie, bez obrotu w 2D.                                                                                                                                                              |
| O7  | Pierścień Narzędzia | Zasoby z `Resources/resources.yaml` z `favorite: true` (dziś 11), przez `bc_resources/services.getResources`. Ikona = monogram (pierwsza litera tytułu) w heksie, kolor z hasza `id`; **bez pobierania favikon/miniatur z sieci** (prywatność, brak zapytań do obcych domen). Klik otwiera URL w nowej karcie (`<a target="_blank" rel="noopener noreferrer">`). Do DTO trafiają tylko adresy `http:`/`https:` (sprawdzenie w `services` przez `new URL`); inne (np. `javascript:`) są pomijane z ostrzeżeniem w `warnings`.                                                                                                                                                                                                                                                                  |
| O8  | Pierścień Skille    | Pusty, półprzezroczysty, przerywany pierścień z etykietą „Skille: wkrótce” (jak D13). Bez danych.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| O9  | Paleta              | Jeden plik `src/features/map/orb/palette.ts`: stałe kolory dla 14 obecnych kategorii + AI-2030 + `inne` (biały). Nieznana kategoria dostaje kolor z zapasowej listy po haszu nazwy. Kolory neonowe na tle `#07080c`. Ten sam kolor w 3D, 2D, legendzie i panelu.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| O10 | Rozmiar punktu      | `size = 1 + 0,6·log2(1 + links) + 0,3·log2(1 + words/200)`, przycięte do `[1, 4]` (jednostki shadera).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| O11 | Ruch                | Motion (auto-rotacja kuli, obrót pierścieni w różnych tempach i kierunkach, przepływ na łukach, intro) domyślnie włączony; `prefers-reduced-motion` wyłącza go na starcie, intro i morfologia stają się natychmiastowe (bez animacji). Stan Motion w `localStorage` (`monolith.map.motion`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| O12 | Przejścia           | Circle ↔ Force: tween pozycji 600 ms (easeInOutCubic). 2D ↔ 3D: morfologia 1200 ms (ta sama krzywa) przez uniform `uMix`. Pozycja w shaderze: `p3 = mix(aStart, aSphere, uIntro)`, `p2 = mix(aFrom2d, aTo2d, uTween)`, `pos = mix(p3, p2, uMix)`. `aStart` = losowy (deterministyczny) punkt startu intro; po zakończeniu tweenu 2D `aTo2d` kopiuje się do `aFrom2d`, a nowy układ trafia do `aTo2d`. Intro: punkty z losowych (deterministycznych) pozycji do kuli w 1500 ms, potem pierścienie wjeżdżają w 600 ms.                                                                                                                                                                                                                                                                          |

## 4. Dane i backend (`contexts/bc_map/`)

Graf ładowany raz, jak dotąd (`GET /api/map/graph`). Zmiany:

**`models.ts` / `schemas.ts`:** `MapNode` i `MapNodeDto` dostają pola:

- `categories: string[]`: wszystkie wartości `categories:` (małe litery; puste dla AI-2030 i projektów),
- `type?: string`: pole `type:` z frontmattera,
- `words: number`: liczba słów treści bez frontmattera.

`MapGraph` / `MapGraphDto` dostaje `tools: { id: string; label: string; url: string }[]` (O7). Stare pola zostają
(stary `Globe` ich używa). Schemat DTO pozostaje bezpieczny dla klienta.

**`repositories.ts`:** `readMapSources` uzupełnia `RawNote` o `categories`, `type`, `words`. Filtr plików mapy
(`_*`, `attachments`, `PROJECT_WORK_FILES`, pliki wprost w `Projects/`) wydzielony do jednej funkcji, z której korzystają
`readMapSources` i nowa `listMapNotePaths(): Set<string>` (tylko listing katalogów, bez czytania plików). Nowa
`readNoteBody(id: string): string | null` dopisuje `.md` i czyta przez `lib/nexus`; wolno ją wołać tylko z `id` już
sprawdzonym w białej liście.

**`services.ts`:**

- `composeGraph(projects, sources, tools)` przenosi nowe pola i `tools`. `getGraph()` staje się `async`: woła
  `bc_resources/services.getResources()`, filtruje `isFavorite` i adresy `http(s)`. Błąd odczytu zasobów → `tools: []`
  i wpis w `warnings`, graf działa dalej. `router.getMapGraph` robi `await`; mocki `getGraph` w istniejących testach
  (`router.test.ts`, `map-projects.boundary.test.ts`) dostają `mockResolvedValue`.
- `getNotePreview(id): MapNotePreview`: `id` musi należeć do białej listy z `listMapNotePaths()` (inaczej `NotFoundError`;
  żadnej ścieżki spoza mapy, żadnego `..`). Zwraca `{ id, excerpt: string | null, hidden?: "work" }`. Dla pliku z
  `Projects/<id>/` projektu z `owner: work` `excerpt` = `null` i `hidden: "work"` (dotąd DTO niosło tylko tytuły, tak
  zostaje). Tytuł, kategoria, typ, linki i projekty panel bierze z grafu, który już ma (krawędzie `link`/`project`),
  więc endpoint nie składa grafu.
- `excerpt`: treść bez frontmattera; usunięte linie nagłówków, `[[cel|alias]]` → `alias` (bez aliasu: `cel`),
  `[tekst](url)` → `tekst`, znaczniki `*`, `_`, `` ` ``, `>`; białe znaki zwinięte do spacji; przy > 400 znakach ucięte
  na ostatniej spacji przed 400 i zakończone „…” (razem ≤ 401). Przykład: `# Tytuł\n\nTo jest **ważne** [[supabase|Supabase]]
i [link](http://x).` → `To jest ważne Supabase i link.`

**`models.ts`:** `MapNotePreview`. **`schemas.ts`:** `MapNoteQuerySchema` (`id`: niepusty, ≤ 300 znaków),
`MapNoteDtoSchema`, `toNoteDto`. **`router.ts`:** `getMapNote(request: NextRequest)` (wzór: `bc_calendar/router.ts`)
parsuje `id`, błędy przez `handleServiceError`.
**`app/api/map/note/route.ts`:** tylko re-eksport `GET`.

Prywatność: nic się nie zapisuje (karta tylko czyta). `Work/` nie jest czytane (bez zmian). Notatki projektów firmowych są
w grafie tak jak dziś (same tytuły); ich treść nie wychodzi przez `/api/map/note` (`hidden: "work"`).

## 5. Frontend: moduły (`src/features/map/orb/`)

Każdy moduł ma jedno zadanie; logika czysta (bez three/DOM) jest w osobnych plikach i ma testy jednostkowe.

| Plik                                                                     | Zadanie                                                                                                                                                                                                                                                                      | Zależy od                    |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `palette.ts`                                                             | kolory kategorii, `colorOf(category)`, tło                                                                                                                                                                                                                                   | —                            |
| `model.ts`                                                               | `OrbGraph`: DTO → tablice typowane (`ids`, `cluster idx`, `color`, `size`), indeks sąsiadów, mapa `id → index`                                                                                                                                                               | `schemas`                    |
| `mockGraph.ts`                                                           | `makeMockGraph(n, seed)`: pełny `MapGraphDto` (z `tiles`, `tools`, `warnings`; 14 kategorii o rozkładzie jak w vaulcie, 8 projektów, linki ~3/węzeł) i `mockExcerpt(id)`; używany tylko w UI i testach                                                                       | `schemas` (typy)             |
| `layouts/types.ts`                                                       | `type Layout = (g: OrbGraph) => Float32Array` (xyz na węzeł; 2D: z = 0) i `LayoutResult` z centrami klastrów                                                                                                                                                                 | —                            |
| `layouts/sphere.ts`                                                      | O5: czapy, relaksacja, klastrowanie w płacie, jitter                                                                                                                                                                                                                         | `types`                      |
| `layouts/pack2d.ts`                                                      | `d3-hierarchy` `pack`: korzeń → kategoria → notatka (wartość = `size²`)                                                                                                                                                                                                      | `types`                      |
| `layouts/force2d.ts`                                                     | `d3-force` z siłą do środka klastra (start z `pack2d`), stała liczba ticków (300) bez animacji w pętli                                                                                                                                                                       | `types`                      |
| `layouts/index.ts`                                                       | rejestr `{ sphere, circle, force }`; nowy układ = nowa funkcja + wpis                                                                                                                                                                                                        | —                            |
| `search.ts`                                                              | wyszukiwanie rozmyte (§6.3)                                                                                                                                                                                                                                                  | —                            |
| `scene/OrbScene.ts`                                                      | klasa imperatywna: renderer, kamery, pętla, stan animacji (mix 2D/3D, tween układu), `setLayout`, `setMode`, `highlight`, `dim`, `flyTo`, `dispose`                                                                                                                          | `three`, pozostałe `scene/*` |
| `scene/points.ts`                                                        | `Points` z `ShaderMaterial`: miękki okrągły sprite, additive blending, atrybuty `aStart`, `aSphere`, `aFrom2d`, `aTo2d`, `aColor`, `aSize`, `aDim`; uniformy `uIntro`, `uTween`, `uMix`, `uTime` (O12)                                                                       | `three`                      |
| `scene/dust.ts`, `scene/starfield.ts`, `scene/atmosphere.ts`             | pył (gdy węzłów < 1000: `1500 − n` ziaren w kolorach klastrów, alfa ≤ 0,25), gwiazdy z paralaksą, fresnel                                                                                                                                                                    | `three`                      |
| `scene/rings.ts`                                                         | trzy pierścienie (nachylenia 18°, −12°, 26°; tempa 0,05 / −0,03 / 0,02 rad/s), heksy jako instancje                                                                                                                                                                          | `three`                      |
| `scene/arcs.ts`                                                          | łuki Béziera z przepływem; bufor przebudowywany tylko przy zmianie wskazanego węzła                                                                                                                                                                                          | `three`                      |
| `scene/labels.ts`                                                        | etykiety klastrów jako DOM (14–16 elementów, nie per węzeł) pozycjonowane rzutem środka klastra, w 3D: skala z odległością i wygaszanie, gdy środek za kulą (`dot(normal, view) < 0`); w 2D: zawsze widoczne w środku bąbla, ukryte, gdy bąbel na ekranie ma promień < 24 px | `three`                      |
| `scene/picking.ts`                                                       | trafienie: rzut punktów i środków heksów na ekran do jednej siatki kubełków; kolejność: heks (promień = promień heksu na ekranie), potem notatka (8 px), w 2D na końcu bąbel kategorii (koło z `pack2d`); czysta funkcja na podanych współrzędnych ekranu                    | —                            |
| `KnowledgeMap.tsx`                                                       | powłoka React: montuje `OrbScene`, trzyma stan UI                                                                                                                                                                                                                            | wszystkie                    |
| `OrbToolbar.tsx`, `CategoryLegend.tsx`, `NotePanel.tsx`, `SearchBox.tsx` | UI z §6                                                                                                                                                                                                                                                                      | `schemas`                    |

Zasady wydajności: pozycje wszystkich układów liczone raz po załadowaniu (Force w Web Workerze nie jest potrzebny przy
5000 węzłach i 300 tickach; jeśli pomiar pokaże > 300 ms, przenosimy do workera) i trzymane w `Float32Array`; w klatce
zmieniają się tylko uniformy (`uTime`, `uMix`, `uTween`) i macierze; jeden draw call na warstwę (punkty, pył, gwiazdy,
heksy, łuki); zero elementów DOM na węzeł.

## 6. Interakcje

1. **Hover/klik węzła:** hover podświetla węzeł i jego łuki (O6); klik przypina zaznaczenie i otwiera `NotePanel`
   (tytuł, kategoria z kolorem, typ, fragment, linki jako przyciski skaczące do węzła, projekty jako heksy-przyciski).
   Esc albo klik w tło zamyka. Panel pobiera `/api/map/note?id=` przy otwarciu (bufor w pamięci na sesję).
2. **Legenda:** klik w kategorię izoluje ją (inne `aDim` = 0,15), drugi klik zdejmuje; w 2D dodatkowo płynny zoom do bąbla.
   Klik w etykietę klastra na scenie robi to samo co w legendzie.
3. **Wyszukiwarka:** `/` (poza polami edycji) ustawia fokus; placeholder „Szukaj w N notatkach… (/)”. Dopasowanie po
   `label` i `id`, po normalizacji (małe litery, bez ogonków, `ł`→`l`); lepszy z dwóch wyników. Podciąg ciągły od
   indeksu `i`: `2 + (i = 0 albo poprzedni znak to spacja, `-`, `\_`, `/` ? 1 : 0) − i/1000`. Inaczej podsekwencja:
   `1 − luki/(luki + len(zapytania))` (luki = liczba pominiętych znaków między pierwszym a ostatnim trafionym). Brak dopasowania = 0,
   pomijany. Kolejność: wynik malejąco, potem krótszy `label`, potem `id`. Trafienia pulsują, reszta `aDim` = 0,15; Enter
   (albo pierwsze trafienie po 300 ms bez pisania) leci kamerą do najlepszego. Esc czyści.
4. **Pasek:** `3D Orb | 2D Map`, w 2D dodatkowo `Circle | Force`, Motion, zakładki Projekty / Skille (podświetlają
   pierścień i otwierają listę), Timeline wyłączony „wkrótce”, przycisk „Dopasuj”.
5. **Kamera:** 3D: obrót przeciąganiem, zoom kółkiem (z ograniczeniem), `flyTo` 800 ms. 2D: pan przeciąganiem,
   zoom kółkiem wokół kursora, „Dopasuj” do wszystkich bąbli.
6. **Dostępność:** płótno ma `aria-label` z liczbami (jak dziś); legenda, wyniki wyszukiwania i panel są zwykłymi
   elementami z klawiaturą; lista klastrów (`MapNodeList`) zostaje pod sceną jako alternatywa.

## 7. Obsługa błędów

- Błąd `/api/map/graph`: jak dziś (komunikat w karcie).
- Brak WebGL (`renderer` nie powstaje): komunikat „Nowa mapa wymaga WebGL” i przycisk powrotu do starej mapy.
- Błąd `/api/map/note`: panel pokazuje tytuł i kategorię z grafu oraz „Nie udało się wczytać fragmentu”.
- `tools` puste: pierścień Narzędzia się nie rysuje.
- `dispose()` przy odmontowaniu zwalnia geometrie, materiały, tekstury i renderer (przełączanie flagi nie może przeciekać kontekstów WebGL).

## 8. Testy

**Vitest (czysta logika):** pliki układów, mocka, wyszukiwarki i `bc_map` mają `// @vitest-environment node`
(domyślne środowisko to jsdom); wszystkie na stałym seedzie 1.

- `palette`: 14 obecnych kategorii + `ai-2030` + `inne` mają różne kolory; `colorOf("nowa-kategoria")` stały między wywołaniami i z listy zapasowej; `inne` = biały.
- `layouts/sphere`: dla mocka 1000 węzłów: wszystkie promienie w `[0,88; 1]`; ten sam wynik przy dwóch wywołaniach
  (determinizm); średnia odległość kątowa punktu od środka własnego płatu < połowy średniej odległości od środków
  pozostałych płatów (próg 0,5 w asercji wprost); dwa węzły o identycznych cechach leżą bliżej siebie niż średnia
  odległość par w ich płacie.
- `layouts/pack2d`: bąble notatek nie nachodzą na siebie (odległość środków ≥ suma promieni − 1e-6); każda notatka mieści się w bąblu swojej kategorii.
- `layouts/force2d`: deterministyczny; średnia odległość od środka własnego klastra mniejsza niż od cudzych.
- `search` (na sztucznej liście etykiet): `"supabase"` trafia `Supabase` (wynik 3) i `supabase-auth-flow` (3), kolejność: `Supabase` pierwszy (krótszy); `"auth"` w `supabase-auth-flow` daje `3 − 9/1000`; `"zolw"` trafia `żółw`; `"spb"` trafia `Supabase` z wynikiem `1 − 2/(2 + 3) = 0,6`; puste zapytanie → brak trafień.
- `mockGraph`: `makeMockGraph(1000, 1)` przechodzi `MapGraphDtoSchema.parse`; ten sam seed → ten sam graf.
- `picking`: punkt 5 px od kursora trafiony, 9 px nie; heks wygrywa z notatką pod nim; w 2D pusty obszar bąbla → kategoria.
- `bc_map` (tymczasowy vault z `setupTempVault`): `composeGraph` przenosi `categories`/`type`/`words`; repozytorium czyta
  `categories: [a, B]` jako `["a", "b"]`; `getNotePreview`: przykład z §4 daje dokładnie oczekiwany tekst, długa notatka
  ≤ 401 znaków i kończy się „…”; `id` spoza mapy (`../CLAUDE`, `Work/x`, `Projects/nexus/tasks`) → `NotFoundError`;
  plik projektu z `owner: work` → `excerpt: null, hidden: "work"`. `getGraph`: `Resources/resources.yaml` z dwoma
  zasobami, jednym ulubionym → `tools` ma jeden; ulubiony z `javascript:` → pominięty + ostrzeżenie; błąd odczytu
  (`vi.mock("@/contexts/bc_resources/services")` rzuca) → `tools: []` + ostrzeżenie.
- Router: zły `id` (pusty) → 400.

**Playwright (`tests/e2e/map-orb.spec.ts`):** flaga przez `page.addInitScript` (`localStorage`), adres `/?mapMock=1000`,
wejście w kartę Mapa kliknięciem w pasku bocznym (karty nie mają tras); vault e2e jest pusty, więc wszystko idzie z mocka.
Scena ustawia `data-state="ready"` na płótnie po intro; test czeka na to zamiast na czas. Zrzuty: Orb po intro, Map Circle, Map
Force, wyszukiwanie, panel notatki. Zrzuty służą do oceny wyglądu po każdym etapie (nie jako snapshoty porównawcze).
Pomiar FPS: przez 3 s `requestAnimationFrame`, tylko raport w logu, bez asercji (headless Chromium renderuje programowo,
wynik niemiarodajny). 60 FPS (§9) sprawdzam ręcznie w zwykłej przeglądarce na danych i mocku 1000 / 5000.

## 9. Kryteria akceptacji (wyłączenie starej mapy w osobnym PR)

1. Na pierwszy rzut oka kula z kolorowych płatów; krawędzie nie dominują (domyślnie niewidoczne).
2. Projekty wyraźnie na orbitującym pierścieniu z heksami; Narzędzia i Skille jako osobne pierścienie.
3. 2D: Circle i Force z animowanym przejściem; morfologia 2D ↔ 3D.
4. 60 FPS na prawdziwych danych i na mocku 1000; przy 5000 płynnie (pomiar ręczny w przeglądarce z GPU).
5. Wyszukiwarka, podświetlenie połączeń i panel działają w obu trybach.
6. Prawdziwe dane podpięte; mock tylko pod `?mapMock=`.

## 10. Kolejność pracy (etapy = commity)

0. Zależności, `palette`, `model`, `mockGraph`, flaga i pusta powłoka.
1. Backend: nowe pola węzła, `tools`, `/api/map/note`.
2. Orb: punkty, układ `sphere`, pył; zrzut i ocena.
3. Pierścienie.
4. Efekty: gwiazdy, fresnel, bloom, winieta, intro, łuki, etykiety.
5. 2D Circle.
6. Force i tween.
7. UI: pasek, wyszukiwarka, legenda, panel.
8. Morfologia 2D ↔ 3D, reduced motion, prawdziwe dane jako domyślne źródło.

Po każdym etapie: zrzut Playwrightem i ocena względem wizji („kula z klastrów, a nie hairball?”), poprawki przed kolejnym.

## 11. Uzupełnienie (2026-11-30, po pierwszym przeglądzie użytkownika)

- **Układ Rings (2D)**, trzeci obok Circle i Force (`layouts/radial.ts`): kategoria = sektor kątowy o szerokości
  ∝ liczba^0,6, notatki w łukach od pustego rdzenia na zewnątrz (kolejność podobieństwa jak w płacie kuli), więc sektory
  mają różne długości. Kropki ostre z cienkim halo (miękka poświata z 3D plus bloom je rozmywały).
- **Poświata kuli** przygaszona i neutralna (`#9aa0b4`, alfa 0,14, fresnel ^7): niebiesko-fioletowa bryła dominowała
  nad punktami.

## 12. Wyłączenie starej mapy (2026-11-30)

Po akceptacji wyglądu i ręcznym pomiarze (ok. 240 FPS na danych i na `?mapMock=5000`, monitor 240 Hz) stara mapa
została usunięta na tej samej gałęzi zamiast osobnym PR: `Globe` z modułami pomocniczymi i testami, przełącznik
„Nowa mapa (beta)” z flagą `monolith.map.orb`, klucze tłumaczeń i style tylko starej mapy. Mapa three.js jest jedynym
widokiem karty. Pola DTO używane wcześniej tylko przez `Globe` (`edges`, `clusterEdges`) zostają bez zmian.
