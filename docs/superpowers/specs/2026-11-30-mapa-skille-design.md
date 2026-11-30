# Mapa: pierścień Skille z danymi z Arsenału

Data: 2026-11-30. Gałąź: `feat/mapa-skille`. Kontekst: `bc_map` (spec karty Mapa `2026-11-14-karta-mapa-design.md` §7 pkt 1–2,
spec nowej mapy `2026-11-30-mapa-orb-design.md` O8).

## 1. Cel

Pierścień Skille na nowej mapie (Orb) przestaje być placeholderem „wkrótce”. Pokazuje kategorie skilli z Arsenału jako heksy
i ich wdrożenia w projektach jako łuki do heksów projektów.

Zamyka to dwa punkty odłożone w §7 specu karty Mapa:

1. **Mapowanie skill → projekt:** źródłem jest pole `deployed` w `Vault/Arsenal/Skills/<slug>/skill.md`
   (wypełniane przez kartę Arsenał, przycisk „Oznacz jako wdrożone”). Nowy format nie jest potrzebny.
2. **Rozmiar Skille:** skille są w Vaulcie od etapu 2 Arsenału, więc mapa nie czyta nic spoza `Vault/`. Wyjątek od zasady
   „aplikacja widzi tylko Vault” nie jest potrzebny.

## 2. Decyzje

| ID  | Temat              | Decyzja                                                                                                                                                                                                                                                                                |
| --- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | Heks               | Jeden heks na kategorię skilli (`category` z frontmattera, 9 dziś). Skill bez kategorii → grupa `inne`. Kolejność: liczba skilli malejąco, potem id; `inne` zawsze ostatnia.                                                                                                           |
| S2  | Źródło danych      | `bc_map/services` woła `bc_arsenal/services.listArsenal()`. Mapa nie parsuje `skill.md` sama (jeden właściciel formatu). `bc_map/repositories.ts` bez zmian.                                                                                                                           |
| S3  | Krawędzie          | Krawędź kategoria → projekt, waga = liczba skilli kategorii wdrożonych w projekcie (skill liczony raz na projekt, `full` i `adapted` bez różnicy). Trzymane w grupie (`projects: {id, weight}[]`), nie w `MapGraph.edges`, żeby nie ruszać liczników linków, kafli i krawędzi skupisk. |
| S4  | Łuki               | Hover na heksie kategorii: łuki do heksów projektów. Hover na heksie projektu: obecne łuki do notatek plus łuki do heksów kategorii skilli, które w nim działają. Waga = jasność łuku (linie WebGL mają stałą grubość 1 px): `0,45 + 0,55·w/wmax`.                                     |
| S5  | Klik               | Klik heksu kategorii otwiera panel `skillGroup`: nazwa kategorii, liczba skilli, lista skilli (nazwa, streszczenie, chipy projektów). Bez linku do karty Arsenał (brak nawigacji do zakładki w `App.tsx`; poza zakresem).                                                              |
| S6  | Zakładka „Skille”  | Panel listy kategorii (jak zakładka Projekty); klik pozycji = klik heksu.                                                                                                                                                                                                              |
| S7  | Nieznany projekt   | Wdrożenie do projektu spoza rejestru: bez krawędzi, jedno ostrzeżenie na projekt: „Mapa: skille wdrożone w nieznanym projekcie „X” (pominięte)”. Chip w panelu też pominięty.                                                                                                          |
| S8  | Błąd odczytu       | `listArsenal()` rzuca → `skills: []`, ostrzeżenie „Mapa: nie udało się odczytać skilli (pierścień Skille pusty)”; reszta grafu bez zmian (jak Narzędzia).                                                                                                                              |
| S9  | Klaster „Skille”   | Zostaje w `clusters` (stary kontrakt), `size` = liczba skilli, bez `soon`.                                                                                                                                                                                                             |
| S10 | Prywatność         | Nazwy kategorii i skilli nie są wrażliwe; łuk do projektu `work` mówi tylko, że skill jest w nim użyty (to samo pokazuje Arsenał). Panel nie dodaje żadnych pól projektu poza nazwą. DTO nie niesie `body`, `templates` ani `description`.                                             |
| S11 | Wygląd pierścienia | Pierścień zostaje przerywany w kolorze `#9aa3c7`; etykieta „Skille · wkrótce” → „Skille”. Heksy kategorii mają stały rozmiar 0,21 (jak Narzędzia), monogram z nazwy kategorii.                                                                                                         |

## 3. Architektura

### 3.1 `contexts/bc_map/`

- `models.ts`:
  ```ts
  export type MapSkill = { slug: string; name: string; summary: string; projects: string[] };
  /** Heks pierścienia Skille (S1). `id` = `skill:<kategoria>`. */
  export type MapSkillGroup = {
    id: string;
    label: string;
    skills: MapSkill[];
    projects: { id: string; weight: number }[];
  };
  export const OTHER_SKILL_CATEGORY = "inne";
  export const skillGroupId = (category: string): string => `skill:${category}`;
  ```
  `MapGraph` dostaje `skills: MapSkillGroup[]`. `MapCluster.soon` zostaje w typie (stare widoki), ale nie jest ustawiane.
- `services.ts`:
  - `buildSkillGroups(skills: SkillSource[], known: Set<string>): { groups: MapSkillGroup[]; warnings: string[] }`:
    czysta funkcja. Skille w grupie posortowane po `name`, `projects` skilla unikalne i posortowane, `projects` grupy
    posortowane wagą malejąco, potem id.
  - `composeGraph(projects, sources, tools = [], skills: SkillSource[] = [])` wywołuje `buildSkillGroups`, ustawia
    `size` klastra Skille na `skills.length`.
  - `getGraph()` pobiera skille przez `skillEntries()` (try/catch wokół `listArsenal()`, filtr `kind === "skill"`).
- `schemas.ts`: `MapSkillDtoSchema`, `MapSkillGroupDtoSchema`, pole `skills` w `MapGraphDtoSchema`, maper w `toMapGraphDto`.
- `router.ts`, `repositories.ts`: bez zmian.

Test architektury zabrania importu cudzego `models` (także `import type`), więc `bc_map/models.ts` ma własny typ wejścia
`SkillSource = { slug: string; name: string; summary: string; category?: string; deployed: { project: string }[] }`,
a `skillEntries()` w `services.ts` mapuje na niego wynik `listArsenal()`. `buildSkillGroups` i `composeGraph` przyjmują
`SkillSource[]`.

### 3.2 UI `src/features/map/orb/`

- `model.ts`: `OrbGraph.skills: MapSkillGroupDto[]` (przepisane z DTO).
- `scene/rings.ts`: `RingsInput.skills: RingItem[]`; `skillsLabel` bez „wkrótce”. `worldPosition(id, ring)` już przyjmuje pierścień.
- `scene/arcs.ts`: `ArcTarget.weight?: number` (0..1, domyślnie 1) mnoży alfę łuku.
- `scene/OrbScene.ts`: `setFocusHex(id, ring = "projects")`. `updateArcs`: dla `skills` łuki z heksu kategorii do heksów
  projektów z wagą; dla `projects` dodatkowo łuki do heksów kategorii, w których projekt występuje.
- `KnowledgeMap.tsx`: hover i klik heksu `skills` → `setFocusHex(id, "skills")` i panel `{ kind: "skillGroup", id }`.
  Zakładka Skille → panel listy kategorii.
- `NotePanel.tsx`: `PanelTarget` dostaje `{ kind: "skillGroup"; id: string }`; gałąź „skills” pokazuje listę kategorii
  zamiast tekstu „wkrótce”. Chip projektu: etykieta z `graph.projects` (brak → pomijany).
- `mockGraph.ts`: 9 kategorii z przykładowymi skillami i wdrożeniami.
- i18n (`pl`, `en`, `map.ts`): `orbSkillsCount` („{{n}} skilli”), `orbSkillsListAria`; usunięcie `orbSoon` i
  `orbSkillsSoonText`, jeśli nic ich już nie używa.

## 4. Testy

Vitest, `tests/unit/contexts/bc_map/`:

1. `buildSkillGroups`: skille A (`testy`, monolith), B (`testy`, monolith + tester-ai), C (bez kategorii, nexus),
   projekty znane {monolith, tester-ai, nexus} → grupy `[skill:testy (A, B), skill:inne (C)]`;
   `skill:testy.projects = [{monolith, 2}, {tester-ai, 1}]`; `skill:inne.projects = [{nexus, 1}]`; brak ostrzeżeń.
2. Skill D (`git`, `ghost`) → grupa `skill:git` z `projects: []`, `D.projects = []`, ostrzeżenie o „ghost”; dwa skille do
   `ghost` → jedno ostrzeżenie.
3. Skill wdrożony dwa razy w tym samym projekcie (dwa wpisy `deployed`) → waga 1.
4. Kolejność: 3 skille w `review`, 1 w `git`, 2 w `inne` → `[review, git, inne]`; remis liczby → po id.
5. `composeGraph` z 3 skillami: klaster `skille` ma `size: 3` i brak `soon`; `edges`, `clusterEdges`, `tiles` identyczne
   jak bez skilli.
6. `getGraph`, gdy `listArsenal` rzuca (mock jak w `orb-tools-error.test.ts`): `skills: []`, ostrzeżenie S8, reszta grafu jest.
7. `schemas`: DTO grupy nie ma `body`, `templates`, `description`; `MapGraphDtoSchema.parse` przechodzi z `skills`.

UI: test jednostkowy `NotePanel` (jeśli istnieje wzorzec w `tests/unit/features/map/`) dla panelu `skillGroup`: tytuł,
liczba skilli, chip nieznanego projektu pominięty. Scena WebGL bez testów jednostkowych; sprawdzenie ręczne w przeglądarce
(hover kategorii → łuki do projektów, hover projektu → łuki do kategorii, klik → panel).

## 5. Poza zakresem

- Link z panelu do karty Arsenał (wymaga nawigacji do zakładki planowania).
- Pojedyncze skille jako punkty lub heksy, rozróżnienie `full`/`adapted` na łukach.
- Agenci i polecenia (etapy 3–4 Arsenału).
