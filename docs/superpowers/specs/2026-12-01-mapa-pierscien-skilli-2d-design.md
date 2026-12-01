# Mapa 2D: skille jako kropki (Circle, Force) i pierścień wokół mózgu (Rings)

Data: 2026-12-01. Gałąź: `feat/mapa-mozg`. Powiązane: `2026-11-30-mapa-skille-design.md` (heksy kategorii skilli na
orbicie), `2026-12-01-mapa-mozg-claude-md-design.md` (mózg, B11–B13).

Spec opisuje stan po dopracowaniu wyglądu z użytkownikiem na prawdziwym vaulcie (232 notatki, 47 skilli). Zastępuje
pierwszą wersję z tego dnia (jeden pierścień na 0,33·r, rdzeń 0,40 w Circle i Force).

## Cel

Skille są widoczne na mapie 2D tak samo jak notatki: kropka = jeden skill. W Circle i Force skille to zwykła
kategoria; w Rings otaczają ikonę CLAUDE.md pełnymi pierścieniami (wzór: screenshot użytkownika z „SKILLS” wokół
„CLAUDE.MD”). 3D bez zmian: heksy kategorii skilli na orbicie.

## Decyzje

| Nr  | Temat              | Decyzja                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | Kropka             | Jedna kropka = jeden skill z `orb.skills[].skills[]`, w kolejności kategorii i skilli. Kolor pomarańczowy (`#D97757` i jaśniejsze odcienie).                                                                                                                                                                                                                                                                                    |
| P2  | 3D                 | Bez zmian: heksy kategorii na nachylonej orbicie. Kropki skilli tylko w 2D.                                                                                                                                                                                                                                                                                                                                                     |
| P3  | Miejsca            | Układy 2D zwracają `LayoutResult.skills: SkillSlots` (`positions`, `radii` na skill, `center`, `radius`, `bubble`, `disk`, `label`). Sfera (3D) ich nie ma.                                                                                                                                                                                                                                                                     |
| P4  | Circle             | `pack2d`: skille to dodatkowy bąbel (klaster `k`, węzły `n…n+m−1`, wartość kropki = mediana `size²` notatek), na końcu wydzielany przez `splitSkills`. Bąbel i podpis „Skille” jak u kategorii; w bąblu < 24 px bez podpisu (reguła `labels.ts`). `bubble = true`, `disk = true`.                                                                                                                                               |
| P5  | Force              | `force2d`: kropki skilli startują z Circle i biorą udział w symulacji jako klaster `k` (kolizje, przyciąganie do środka; bez linków). Bez bąbla, jak inne kategorie w Force: `bubble = false`, `disk = true`.                                                                                                                                                                                                                   |
| P6  | Rings              | `skillRows(groups, BRAIN_ROWS = 3)`: skille po kolei, bez przerw między kategoriami, w pełnych pierścieniach od 3. rzędu na zewnątrz. Liczba rzędów = najmniejsza przy odstępie ≥ `MIN_SPACING = 0,85` (notatki: 1); pozycje dzielone między rzędy proporcjonalnie do obwodu, każdy rząd równo po całym okręgu, pierwsza pozycja na górze. Więcej skilli = więcej rzędów (środek rośnie sam). `bubble = false`, `disk = false`. |
| P7  | Środek Rings       | Notatki zaczynają się `SKILL_GAP = 1,5` rzędu za ostatnim rzędem skilli. Bez skilli: przy mózgu od rzędu `BRAIN_ROWS`, bez mózgu jak dawniej od `CORE_ROWS = 9`.                                                                                                                                                                                                                                                                |
| P8  | Rozmiar            | Średnica kropki = `2·radius·pxPerUnit` z układu, czyli jak notatki w tym układzie, rośnie z zoomem (min. 3 px).                                                                                                                                                                                                                                                                                                                 |
| P9  | Wygląd             | Circle/Force: krążek z jaśniejszym brzegiem (jak notatki z `uDisk = 1`). Rings: świecąca kropka z jasnym środkiem; poświata z `box-shadow` zastępuje bloom z WebGL, którego kropki DOM nie dostają. Bez linii okręgu pod kropkami.                                                                                                                                                                                              |
| P10 | Przejścia          | Scena przechowuje `skillsFrom/To` i co klatkę liczy `lerpSkillSlots(…, uTween)`: kropki przelatują między Circle, Force i Rings razem z notatkami. Widoczne dopiero po zakończeniu morfologii do 2D (`mix > 0,99`), jak ikona mózgu.                                                                                                                                                                                            |
| P11 | Heksy kategorii    | W 2D heks kategorii jedzie do środka swoich kropek (`skillGroupCenters`) i gaśnie (`opacity · (1 − mix)`); trafienia heksów skilli wyłączone przy `mix > 0,5`; okrąg 2D i podpis skilli z `Rings` gasną. `worldPosition(id, "skills")` w 2D = środek kropek kategorii, więc łuki projekt ↔ kategoria i mózg → kategoria trafiają w kropki.                                                                                      |
| P12 | Wykonanie          | Kropki, bąbel i podpis w DOM: komponent `SkillRing2d` napędzany słuchaczem klatek sceny (`addFrameListener`, kilka nakładek naraz), pozycje przez `scene.project()`.                                                                                                                                                                                                                                                            |
| P13 | Interakcja         | Hover kropki: podpis „nazwa · kategoria”, fokus `{kind: "hex", id: groupId, ring: "skills"}` (łuki kategorii do projektów), kropki tej kategorii jaśniejsze, reszta przygaszona. Klik: podgląd skilla (`previewSkill`). Panel kategorii przez przycisk „Skille” (przy otwartym panelu jego kropki aktywne). Izolacja kategorii notatek przygasza skille. Kropka = `button` z `aria-label` „Skill: nazwa (kategoria)”.           |
| P14 | Ikona mózgu        | Bez pierścienia z kreskami. W Rings średnica ikony = promień pierwszego rzędu skilli w px (28–96 px), więc wypełnia środek przy każdym zoomie; podpis „CLAUDE.MD” w Rings tylko po najechaniu albo kliknięciu (inaczej wchodzi na skille). Circle/Force: 64 px, podpis zawsze.                                                                                                                                                  |
| P15 | Liście mózgu       | Bez kresek od ikony. Kropki i podpisy liści tylko po kliknięciu ikony (inaczej kolidują ze skillami); w Rings wewnątrz pierwszego rzędu skilli (min. 44 px).                                                                                                                                                                                                                                                                    |
| P16 | Rdzeń Circle/Force | Bez zmian względem B12: `BRAIN_CORE = 0,28`, tylko przy mózgu (skille nie siedzą w środku).                                                                                                                                                                                                                                                                                                                                     |

## Pliki

- `src/features/map/orb/layouts/types.ts`: `SkillSlots`, `LayoutResult.skills`.
- `src/features/map/orb/layouts/skills.ts` (nowy): `skillCount`, `splitSkills`, `lerpSkillSlots`, `skillGroupCenters`.
- `layouts/pack2d.ts`, `layouts/force2d.ts`, `layouts/radial.ts`: miejsca skilli (P4–P7).
- `src/features/map/orb/rings2d.ts`: `skillRows`, `MIN_SPACING`.
- `src/features/map/orb/scene/OrbScene.ts`: `addFrameListener`, `skillSlots()`, przejście skilli, `brainIconPx`, liście w Rings.
- `src/features/map/orb/scene/rings.ts`: heksy kategorii w 2D (P11).
- `src/features/map/orb/SkillRing2d.tsx` (nowy), `BrainOverlay.tsx`, `KnowledgeMap.tsx`, `orb.css`, `src/i18n/locales/{pl,en}/map.ts` (`orbSkillDot`).

Backend (`contexts/bc_map`), DTO i vault bez zmian; nic się nie zapisuje.

## Testy

- `skillRows.test.ts`: kolejność bez przerw, pierwsza na górze; dwa rzędy z równą gęstością (9 skilli od R = 1 → 3 i 6); 47 skilli od rzędu 3 → 2 pełne rzędy, odstęp ≥ `MIN_SPACING`; puste kategorie pomijane.
- `pack2d.test.ts`, `force2d.test.ts`, `radial.test.ts`, `coreCases.ts`: rdzeń 0,28 przy mózgu, bez mózgu wynik bez zmian, Rings w kole 1 bez nakładania kropek.
- `SkillRing2d.test.tsx`: brak przed końcem morfologii; pozycja i średnica z układu; klik → podgląd; hover → fokus i podpis; aktywna kategoria; przygaszenie; układ bez skilli.
- `BrainOverlay.test.tsx`: liście tylko w zaznaczeniu.
- e2e `map-orb.spec.ts` „skille w 2D”: bąbel w Circle, Force, Rings bez bąbla, podpis po najechaniu.

**Weryfikacja wyglądu:** zrzuty z prawdziwego vaulta (dev 3100, tylko odczyt), nie z mocka: mock ma inne liczby
notatek i skilli i dawał mylące zrzuty.
