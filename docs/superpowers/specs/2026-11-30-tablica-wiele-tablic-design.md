# Tablica: wiele tablic z przełączaniem — projekt

Data: 2026-11-30. Kontekst: `contexts/bc_board`, karta Tablica (`src/features/board/`).

## Po co

Dziś karta Tablica ma jedną tablicę (`Vault/Board/board.json`), oglądaną jako płótno albo lista. Każdy nowy temat
(np. kolejny schemat n8n) ląduje na tej samej tablicy i koliduje z poprzednim. Cel: wiele niezależnych tablic,
przełączanych w nagłówku karty, tak jak osobne dokumenty w Mapach myśli.

Poza zakresem: przenoszenie kafelków między tablicami, archiwum tablic, kolejność ręczna, adres URL tablicy.

## Decyzje użytkownika

| Pytanie            | Decyzja                                                              |
| ------------------ | -------------------------------------------------------------------- |
| Przełączanie       | Rozwijane menu w nagłówku; od razu otwiera się ostatnia tablica      |
| Istniejąca tablica | Jednorazowa migracja skryptem (bez ścieżki starego formatu w kodzie) |
| Usuwanie           | Trwałe, z potwierdzeniem (vault ma historię git)                     |
| Nowa tablica       | Pusta, z nazwą podaną przy tworzeniu                                 |

## Dane w vaulcie

Jeden plik na tablicę: `Board/<id>.json`.

```json
{
  "title": "Tablica",
  "tiles": [],
  "frames": [],
  "edges": [],
  "createdAt": "ISO",
  "updatedAt": "ISO"
}
```

- `id` = nazwa pliku bez `.json`, wzorzec `[A-Za-z0-9_-]{1,64}`; nowe id z `generateId()` (`lib/nexus/record-helpers.ts`).
  `id` spoza wzorca (np. `../x`) traktujemy jak nieistniejące (404), ścieżki nie budujemy.
- `title`: 1–100 znaków po `trim`. Plik bez poprawnego `title` jest uszkodzony.
- `tiles`, `frames`, `edges`: bez zmian względem dzisiejszego formatu (walidacja `parseBoard`).
- Zapis tablicy nadpisuje plik (ostatni wygrywa), zachowuje `title` i `createdAt`, ustawia `updatedAt`.
- Uszkodzony plik jest pomijany na liście; jego otwarcie zwraca błąd z nazwą pliku.
- Brak plików w `Board/` = brak tablic (aplikacja niczego sama nie tworzy).

Istniejący `Board/board.json` już pasuje do wzorca: to tablica o `id` = `board`. Migracja dopisuje mu tylko pola.

## Migracja: `scripts/migrate-board-multi.ts`

- Czyta `Board/board.json` z vaulta z `NEXUS_VAULT_PATH` (jak inne skrypty z `scripts/`).
- Brak pliku: komunikat „brak Board/board.json, nic do zrobienia”, kod 0.
- Plik ma już `title`: komunikat „już zmigrowany”, kod 0, bez zapisu.
- W przeciwnym razie dopisuje `title: "Tablica"` i `createdAt` (= `updatedAt` z pliku, a gdy go brak, bieżący czas);
  `tiles`, `frames`, `edges`, `updatedAt` bez zmian. Nazwa pliku bez zmian (ciągła historia git).
- Uszkodzony JSON: błąd z nazwą pliku, kod 1, bez zapisu.
- Kolejność: merge kodu → uruchomienie skryptu na prawdziwym vaulcie za zgodą użytkownika (wcześniej tylko na
  `setupTempVault()`). Między merge'em a migracją `board.json` bez `title` jest pomijany na liście, więc migrację
  robimy od razu po merge'u, przed otwarciem karty.

## API (`contexts/bc_board`)

| Trasa                          | Metoda | Wejście                                        | Wynik                                     |
| ------------------------------ | ------ | ---------------------------------------------- | ----------------------------------------- |
| `app/api/boards/route.ts`      | GET    | —                                              | `BoardSummaryDto[]`, `updatedAt` malejąco |
| `app/api/boards/route.ts`      | POST   | `{ title }`                                    | 201, `BoardDocDto`                        |
| `app/api/boards/[id]/route.ts` | GET    | —                                              | `BoardDocDto` / 404                       |
| `app/api/boards/[id]/route.ts` | PUT    | `{ tiles, frames, edges }` (`BoardBodySchema`) | `BoardDocDto` / 404                       |
| `app/api/boards/[id]/route.ts` | PATCH  | `{ title }`                                    | `BoardDocDto` / 404                       |
| `app/api/boards/[id]/route.ts` | DELETE | —                                              | 204 / 404                                 |

`app/api/board/route.ts` i handlery `getBoard`/`putBoard` bez id znikają (jedynym klientem był `BoardTab`).
Pliki tras to tylko re-eksport handlerów z `@/contexts/bc_board/router`.

Pliki kontekstu:

- `models.ts`: `Board` bez zmian; nowe `BoardDoc = Board & { id, title, createdAt, updatedAt }`,
  `BoardSummary = { id, title, updatedAt }`; `StoredBoard` dostaje `title`, `createdAt`, `updatedAt` (`unknown`).
- `schemas.ts`: `BoardTitleSchema` (string, trim, 1–100), `CreateBoardBodySchema`, `RenameBoardBodySchema`,
  `BoardSummaryDto`, `BoardDocDto` (= `BoardDto` + `id`, `title`, `updatedAt`) i mapery; `parseBoard`,
  `normalizeBoard`, `BoardBodySchema` bez zmian.
- `repositories.ts`: `listBoards()`, `getBoard(id)`, `createBoard(title)`, `saveBoard(id, board)`,
  `renameBoard(id, title)`, `deleteBoard(id)`; wzór: `contexts/bc_mind_maps/repositories.ts` (`ID_PATTERN`,
  `listVaultFiles`, `updateVaultFile`, `deleteVaultFile`). Nieznane id → `DomainError(…, 404)`.
- `services.ts`: cienka warstwa jak dziś; walidacja zawartości przy odczycie przez `parseBoard`.
- `router.ts`: `listBoards`, `createBoard`, `getBoardById`, `putBoardById`, `patchBoardById`, `deleteBoardById`;
  błędy przez `handleServiceError`.

Test architektury bez zmian (`bc_board/repositories` już importuje `vault-fs`).

## Interfejs (`src/features/board/`)

**Nagłówek** (`BoardTab.tsx`, `.plo-head`): zamiast stałego „Tablica” tytuł otwartej tablicy z przyciskiem ▾,
który otwiera menu `BoardSwitcher.tsx`:

- lista tablic (`updatedAt` malejąco), bieżąca zaznaczona; klik przełącza;
- „+ Nowa tablica”: okno z nazwą (wzór `FrameNameDialog`), `POST`, potem otwarcie nowej;
- „Zmień nazwę”: to samo okno, `PATCH`;
- „Usuń”: `ConfirmDeleteDialog` z liczbą kafelków, `DELETE`, potem otwarcie pierwszej z listy (albo pusty stan).

Liczniki, „Pobierz HTML” i przełącznik płótno/lista zostają. Eksport HTML bierze tytuł tablicy do nagłówka pliku
i do nazwy pliku (`exportFileName`).

**Pamięć (localStorage):**

- `board-active-id`: ostatnio otwarta tablica; brak lub nieistniejąca → pierwsza z listy.
- `board-viewport:<id>`: położenie płótna per tablica (`boardViewport.ts` dostaje `id`). Dla `id` = `board`,
  gdy nowego klucza brak, odczyt bierze stary `board-viewport` (widok po migracji się nie przesuwa).
- Widok płótno/lista: wspólny dla wszystkich tablic.

**Przełączanie bez wyścigów:**

- `load(id)` i `persist(id, next)` niosą `id`; odpowiedź trafia do stanu tylko, gdy `id === activeIdRef.current`
  (wzór `useMindMapDocument.ts`). Spóźniony zapis A trafia do pliku A i nie zmienia ekranu B.
- `<BoardCanvas key={activeId}>`: przemontowanie czyści okna, zaznaczenie i stan React Flow; przy przełączeniu
  zerujemy `openTileId`, `canvasDialog`, `saveError`.

**Pusty stan:** brak tablic → komunikat i przycisk „Utwórz tablicę” (to samo okno nazwy).

Teksty: nowe klucze w `src/i18n/locales/{pl,en}/planning.ts`.

## Błędy

- Nieznane albo niepoprawne `id`: 404.
- Uszkodzony plik: pomijany na liście; `GET` zwraca błąd z nazwą pliku.
- Pusty lub za długi tytuł, zła zawartość tablicy: 400 (zod / `parseBoard`).
- Konflikt zapisu (`ConflictError` z `vault-fs`): 409; UI pokazuje istniejący komunikat o błędzie zapisu.
- Błąd listy przy wejściu: istniejący stan „nie udało się wczytać” z „Spróbuj ponownie”.

## Testy (Vitest, zapisy tylko przez `setupTempVault()`)

`tests/unit/contexts/bc_board/`:

- `repositories`: lista pomija uszkodzony plik i plik bez `title`, sortuje `updatedAt` malejąco;
  `createBoard("Plan")` tworzy plik z `title: "Plan"` i pustymi `tiles`/`frames`/`edges`; `saveBoard` zachowuje
  `title` i `createdAt`; `renameBoard` nie zmienia kafelków; `deleteBoard` usuwa plik; nieznane id i `../x` → 404.
- `schemas`: tytuł `"  "` → błąd, 101 znaków → błąd, `" Plan "` → `"Plan"`.
- `router`: GET lista 200; POST 201 / 400 (pusty tytuł); GET/PUT/PATCH/DELETE 200/204 i 404 dla nieznanego id.

`tests/unit/features/board/`:

- `BoardTab`: otwiera tablicę z `board-active-id`; gdy jej brak, pierwszą z listy; po przełączeniu A→B spóźniona
  odpowiedź PUT tablicy A nie zmienia widoku B; pusta lista → przycisk „Utwórz tablicę”; usunięcie bieżącej
  otwiera następną.
- `BoardSwitcher`: lista, zaznaczenie bieżącej, wywołania utwórz / zmień nazwę / usuń.
- `boardViewport`: klucz zależy od id; `board` czyta stary `board-viewport`, inne id nie.
- `boardExport`: tytuł tablicy w nagłówku i w nazwie pliku.

`tests/unit/scripts/migrate-board-multi.test.ts`: dopisuje `title` i `createdAt`, `tiles` bez zmian; drugie
uruchomienie niczego nie zmienia; brak pliku → kod 0 bez zapisu; uszkodzony JSON → kod 1 bez zapisu.

## Dokumentacja

`docs/nexus-vault-formaty-yaml.md`, sekcja „Tablica”: `Board/<id>.json`, pole `title`, `createdAt`, brak tablic,
migracja. `docs/mockups/karty/STAN-W-KODZIE.md`: ścieżka pliku tablicy.

## Prywatność

Tablice nie należą do `Work/`; brak `owner: work`. Bez zmian względem dzisiejszej tablicy.
