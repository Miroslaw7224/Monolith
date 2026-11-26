# Tablica: etykieta kafelka i eksport do pliku HTML (design)

Data: 2026-11-26. Karta: Tablica (`bc_board`, `src/features/board/`).

## Część 1: etykieta kafelka

Mała linia nad tytułem kafelka (np. nazwa węzła n8n: „Switch”). Pole ogólne, nie związane z n8n.

- Dane: opcjonalne pole kafelka `label?: string` (po przycięciu 0–100 znaków). W `board.json` klucz `label` jest
  zapisywany tylko, gdy etykieta jest niepusta; brak klucza = brak etykiety, stare pliki działają bez zmian.
- `contexts/bc_board/models.ts`: `BoardTile.label?: string`. `schemas.ts`: zod `label: z.string().max(100).optional()`;
  `normalizeBoard` przycina i usuwa pustą etykietę; `BoardTileDto.label?: string`. Router, services i repositories
  bez zmian (repozytorium zapisuje to, co dostanie).
- `TileNode.tsx`: gdy `label` niepusta, nad tytułem `<span className="plo-tile__label">` (mono, 10px, wersaliki,
  kolor `--muted`, jedna linia z „…”). Bez etykiety DOM bez zmian.
- `TileDialog.tsx`: pole „Etykieta” nad „Tytułem” (`maxLength` 100); `onSave` dostaje `{ label, title, note }`.
  `boardActions.updateTileText(board, id, title, note, label?)`: `label` podane → przycięte do 100, puste usuwa klucz;
  pominięte → etykieta bez zmian.
- `BoardList.tsx`: etykieta (`plo-board-item__label`) nad tytułem.
- i18n `planning`: `boardTileLabel` („Etykieta” / „Label”).
- `docs/nexus-vault-formaty-yaml.md`, sekcja Tablica: opis pól kafelka z `label`.
- Migracja jednorazowa (poza kodem, skrypt w scratchpadzie): w `Vault/Board/board.json` tytuł `X · Y` →
  `label: X`, `title: Y`; kopia pliku przed zmianą.

Testy: `parseBoard` bez `label` → brak klucza; `label: "  Switch "` → `"Switch"`; `label: "  "` → brak klucza;
101 znaków → błąd. `TileNode`: z etykietą jest `.plo-tile__label` z tekstem, bez etykiety go nie ma. `TileDialog`:
zapis przekazuje wpisaną etykietę. `updateTileText`: `label` `""` usuwa klucz, pominięty zostawia. `BoardList`:
etykieta widoczna.

## Część 2: eksport do pliku HTML

## Cel

Pobranie tablicy jako jednego pliku, który otwiera się podwójnym kliknięciem w przeglądarce i pozwala przeczytać
**pełne** opisy kafelków (na płótnie opis jest ucięty do 2 linii). Z pliku można zrobić PDF przez Ctrl+P.

## Zakres

- Przycisk „Pobierz HTML” w nagłówku karty Tablica (obok przełącznika Płótno / Lista).
- Plik `tablica-RRRR-MM-DD.html` (EN: `board-RRRR-MM-DD.html`), data lokalna z chwili eksportu.
- Poza zakresem: PNG/PDF/Markdown/JSON, import, eksport fragmentu (zaznaczenia), wiele tablic.

## Architektura

Tylko klient. Tablica jest już załadowana w `BoardTab`, więc nie ma nowej trasy API, zmian w `contexts/bc_board/`
ani zapisu do vaulta.

- `src/features/board/boardExport.ts` (nowy, czyste funkcje):
  - `orderBoard(board): ExportSection[]`: kolejność czytania i numeracja (niżej).
  - `boardToHtml(board: BoardDto, labels: BoardExportLabels, exportedAt: Date): string`: cały dokument HTML.
  - Etykieta `Switch` → w opisach `<p class="label">Switch</p>` przed `<h3>`; w SVG jej nie ma.
- `exportFileName(prefix: string, date: Date): string` → `"<prefix>-RRRR-MM-DD.html"`.
  - `downloadBoardHtml(html: string, fileName: string): void`: `Blob` (`text/html;charset=utf-8`),
    `URL.createObjectURL`, tymczasowy `<a download>`, `revokeObjectURL`.
- `BoardTab.tsx`: przycisk wywołuje `boardToHtml(board, …, new Date())` i `downloadBoardHtml`. Przycisk wyłączony,
  gdy tablica nie ma kafelków ani ramek.
- i18n `planning` (pl i en): `boardExportButton` („Pobierz HTML” / „Download HTML”), `boardExportFilePrefix`
  („tablica” / „board”), `boardExportTitle` („Tablica” / „Board”), `boardExportedAt` („Wyeksportowano” / „Exported”),
  `boardExportNext` („Dalej” / „Next”), `boardExportOutside` (to samo co etykieta listy „poza ramkami”).
  `BoardExportLabels` to obiekt z tymi tekstami; `boardToHtml` nie woła i18n (łatwy test).

## Kolejność i numeracja

- Ramki sortowane po `y`, potem `x` (rząd po rzędzie, od lewej). Kafelki w ramce: po `y`, potem `x`.
- Kafelki bez ramki (albo z nieistniejącą ramką) na końcu, w sekcji „poza ramkami”, tak samo sortowane; sekcji brak,
  gdy jest pusta. Ramka bez kafelków ma sekcję z samym nagłówkiem.
- Numer kafelka `1..N` globalnie, w tej kolejności. Ten sam numer jest na schemacie i przy opisie.

## Zawartość pliku

1. `<title>` i `<h1>`: `boardExportTitle`; pod nim „Wyeksportowano: RRRR-MM-DD GG:MM”.
2. **Schemat** (inline SVG), gdy są kafelki lub ramki: `viewBox` = obrys wszystkich ramek i kafelków + margines 40.
   - Ramka: prostokąt z tytułem w lewym górnym rogu.
   - Kafelek: prostokąt (`x, y, w, h` z tablicy) z tekstem `n. tytuł`; tytuł dłuższy niż mieści się w szerokości
     (≈ `floor((w - 16) / 7)` znaków) ucięty z „…” (pełny tytuł jest w opisach).
   - Strzałka: linia od środka prawej krawędzi źródła do środka lewej krawędzi celu, z grotem (jak uchwyty na płótnie).
3. **Opisy**: dla każdej sekcji `<h2>` z tytułem ramki, potem każdy kafelek: etykieta (gdy jest) jako mała linia
   `<p class="label">` nad `<h3>n. tytuł</h3>`, opis
   (`white-space: pre-wrap`; pusty opis = brak akapitu) i linia „Dalej: 5. Tytuł, 6. Tytuł” z krawędzi wychodzących
   (po numerze celu rosnąco; brak krawędzi = brak linii).
4. Bez skryptów i zasobów zewnętrznych; CSS inline, jasny motyw, `@media print` (schemat na osobnej stronie,
   `h3` bez łamania od opisu).

## Bezpieczeństwo

Każdy tekst z tablicy (tytuły ramek i kafelków, etykiety, opisy) przechodzi przez `escapeHtml` (`& < > " '`), także w SVG.
Plik nie zawiera `<script>`.

## Testy (Vitest)

`tests/unit/features/board/boardExport.test.ts`:

- Kolejność: ramki A (y=0,x=400), B (y=0,x=0), C (y=500,x=0) → sekcje B, A, C; kafelki w ramce po y, potem x;
  kafelek luźny i kafelek z nieznaną ramką → sekcja „poza ramkami” na końcu i numer N.
- Numeracja ciągła przez sekcje (B: 1–2, A: 3, luźne: 4).
- „Dalej”: kafelek 1 z krawędziami do 3 i 2 → „Dalej: 2. …, 3. …”; kafelek bez krawędzi wychodzących → brak „Dalej”.
- Pełny opis wielolinijkowy jest w pliku dosłownie (z `\n`).
- Escapowanie: tytuł `<img src=x onerror=alert(1)>` i opis `"a" & 'b'` → w wyniku tylko formy `&lt;…`, `&quot;`,
  `&amp;`, `&#39;`; wynik nie zawiera `<script` ani `<img`.
- Pusta tablica → dokument bez `<svg`, z tytułem.
- SVG: kafelek `x=10,y=20,w=280,h=110` → `<rect x="10" y="20" width="280" height="110"`; strzałka zaczyna się
  w `(290, 75)`; `viewBox` = `minX−40 minY−40 szerokość+80 wysokość+80` obrysu.
- Tytuł dłuższy niż szerokość → w SVG ucięty z „…”, w opisach pełny.
- Etykieta `Switch` → w opisach `<p class="label">Switch</p>` przed `<h3>`; w SVG jej nie ma.
- `exportFileName("tablica", new Date(2026, 10, 26, 23, 30))` → `"tablica-2026-11-26.html"`.

`tests/unit/features/board/BoardTab.test.tsx`: klik „Pobierz HTML” woła `URL.createObjectURL` z `Blob` typu
`text/html` i klika link z `download="tablica-….html"`; przy pustej tablicy przycisk jest wyłączony.

## Prywatność

Tablica nie należy do `Work/`; eksport nie zapisuje nic do vaulta. Plik trafia tam, gdzie przeglądarka zapisuje
pobrane pliki.
