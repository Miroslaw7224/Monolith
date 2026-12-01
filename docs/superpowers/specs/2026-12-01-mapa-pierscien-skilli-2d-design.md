# Mapa 2D: pierścień skilli wokół mózgu

Data: 2026-12-01. Gałąź: `feat/mapa-mozg`. Powiązane: `2026-11-30-mapa-skille-design.md` (pierścień Skille, heksy
kategorii), `2026-12-01-mapa-mozg-claude-md-design.md` (mózg, pusty rdzeń B12, liście B13).

## Cel

W mapie 2D skille schodzą z zewnętrznej orbity i tworzą pierścień pomarańczowych kropek między ikoną mózgu a notatkami
(wzór: screenshot użytkownika, pierścień „SKILLS” wokół „CLAUDE.MD”). Kropka = jeden skill. Widać od razu, jakie skille
ma „mózg” pod ręką, bez otwierania panelu.

## Decyzje

| Nr  | Temat       | Decyzja                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1  | Kropka      | Jedna kropka = jeden skill (`MapSkillDto`) z `orb.skills[].skills[]`. Dziś ok. 47 skilli w 9 kategoriach.                                                                                                                                                                                                                                                                                                                            |
| P2  | 3D          | Bez zmian: heksy kategorii na nachylonej orbicie.                                                                                                                                                                                                                                                                                                                                                                                    |
| P3  | Rdzeń       | `BRAIN_CORE` 0,28 → 0,40 (zmiana B12, zatwierdzona 2026-12-01). Rdzeń włączony, gdy istnieje mózg **albo** jest co najmniej jeden skill; bez obu układ 2D identyczny jak dziś.                                                                                                                                                                                                                                                       |
| P4  | Promień     | Pierścień skilli na `SKILL_RING_2D = 0,33·r` (r = promień układu 2D). Liście mózgu bez zmian (`max(0,22·r·px, 72 px)`).                                                                                                                                                                                                                                                                                                              |
| P5  | Układ       | Czysta funkcja `skillDots2d(groups, radius)`: kropki w kolejności kategorii i skilli w kategorii; między sąsiednimi kategoriami jedna pusta pozycja (także między ostatnią a pierwszą, gdy kategorii > 1). Liczba pozycji `N = skille + (kategorie > 1 ? kategorie : 0)`; pozycja `k` pod kątem `π/2 − 2πk/N` (pierwsza na górze, dalej zgodnie z ruchem wskazówek, jak `hexPositions2d`). Kategoria bez skilli nie zajmuje miejsca. |
| P6  | Środek łuku | `skillDots2d` zwraca też dla każdej kategorii punkt na okręgu pod kątem średnim jej pierwszej i ostatniej kropki (`groupCenters: Map<groupId, {x,y}>`).                                                                                                                                                                                                                                                                              |
| P7  | Przejście   | W 2D heks kategorii jedzie z orbity do środka swojego łuku (`lerp(p3, groupCenter, mix)`) i gaśnie (`opacity · (1 − mix)`); trafienia heksów skilli wyłączone, gdy `mix > 0,5`. Okrąg 2D skilli z `Rings` znika (zastępuje go pierścień kropek). `worldPosition(id, "skills")` w 2D = środek łuku, więc łuki projekt ↔ kategoria i mózg → kategoria trafiają w pierścień bez zmian w `Arcs`.                                         |
| P8  | Wykonanie   | Kropki w DOM (wariant A), nowy komponent `SkillRing2d.tsx` w tej samej nakładce co `BrainOverlay` (wspólny kontener nad płótnem). Pozycje co klatkę przez `scene.project()` jak liście; widoczne dopiero po zakończeniu morfologii do 2D (`uMix` ≈ 1, ta sama reguła co ikona mózgu). Stały rozmiar w px przy zoomie (jak liście).                                                                                                   |
| P9  | Wygląd      | Kropka 7 px, kolor `#D97757` (pierścień ikony mózgu), lekka poświata; cienki okrąg pod kropkami (SVG nakładki, `opacity` ok. 0,35); podpis „SKILLE” (`map:orbSkills`) nad pierścieniem. Dzisiejszy sprite `skillsLabel` w `Rings` gaśnie w 2D.                                                                                                                                                                                       |
| P10 | Hover       | Hover kropki: podpis „nazwa · kategoria” obok kropki, fokus `{kind: "hex", id: groupId, ring: "skills"}` (łuki kategorii do projektów jak dziś przy hoverze heksu). Wyjście kursora czyści hover.                                                                                                                                                                                                                                    |
| P11 | Klik        | Klik kropki = podgląd skilla (`previewSkill(slug, name)`, `PreviewModal`). Panel kategorii dostępny przez przycisk „Skille” w pasku (bez zmian).                                                                                                                                                                                                                                                                                     |
| P12 | Zaznaczenie | Gdy fokus (hover lub przypięty) to kategoria skilli, jej kropki są jaśniejsze i większe (klasa `is-active`), pozostałe przygaszone.                                                                                                                                                                                                                                                                                                  |
| P13 | Dostępność  | Kropka = `button` z `aria-label` „Skill: nazwa (kategoria)”; `pointer-events: auto` tylko na kropkach, scroll i przeciąganie przechodzą do płótna.                                                                                                                                                                                                                                                                                   |

## Pliki

- `src/features/map/orb/rings2d.ts`: `SKILL_RING_2D`, `skillDots2d` (P5, P6).
- `src/features/map/orb/layouts/core.ts`: `BRAIN_CORE = 0.40` (P3).
- `layouts/pack2d.ts`, `layouts/force2d.ts` / miejsce wywołania: warunek rdzenia „mózg albo skille” (P3).
- `src/features/map/orb/scene/rings.ts`: heksy skilli w 2D do środka łuku i gaszenie, okrąg 2D i `skillsLabel` skilli gasną, `screenTargets` bez heksów skilli przy `mix > 0,5` (P7, P9).
- `src/features/map/orb/SkillRing2d.tsx` (nowy): kropki, okrąg, podpis, hover, klik (P8–P13).
- `src/features/map/orb/KnowledgeMap.tsx`: podpięcie (`orb.skills`, fokus, `previewSkill`).
- `src/features/map/orb/orb.css`: style kropek.
- `docs/superpowers/specs/2026-12-01-mapa-mozg-claude-md-design.md`: B12 0,28 → 0,40 z odsyłaczem tutaj.

Backend (`contexts/bc_map`), DTO i vault bez zmian; nic się nie zapisuje.

## Testy

- `rings2d` (`skillDots2d`), promień 100:
  - kategorie A (2 skille), B (2 skille): 4 kropki, `N = 6`; pierwsza kropka w (0, 100); wszystkie w odległości 100 od (0,0); między ostatnią kropką A a pierwszą B jedna pusta pozycja (kąt 2·60°);
  - jedna kategoria z 3 skillami: `N = 3`, bez przerw;
  - kategoria bez skilli pomijana (brak w `groupCenters`);
  - środek łuku A pod kątem średnim jego dwóch kropek, odległość 100;
  - 0 skilli → pusta lista, pusta mapa.
- `pack2d` / `force2d`: z rdzeniem nic bliżej niż 0,40·r od (0,0); bez mózgu i bez skilli wynik identyczny jak dziś.
- `SkillRing2d.test.tsx` (scena zamockowana): przed końcem morfologii brak kropek; po niej 4 przyciski z `aria-label`; klik woła `onPreview` z właściwym `slug` i nazwą; hover woła fokus z `groupId`; zaznaczona kategoria → jej kropki mają `is-active`.
- e2e mapy 2D: po przejściu do 2D kropki skilli widoczne wokół ikony mózgu.

**Weryfikacja:** `/verify` (tsc, vitest, lint) przez cursora; ręczny przegląd na 3100 (2D: pierścień, przerwy między
kategoriami, hover z łukami, klik → podgląd, przejście 3D ↔ 2D bez skoków; 3D: heksy na orbicie jak dawniej).
