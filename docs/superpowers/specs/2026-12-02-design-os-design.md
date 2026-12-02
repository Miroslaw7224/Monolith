# Design OS: półka z inspiracjami wyglądu (etap A)

Data: 2026-12-02. Status: do zatwierdzenia. Etap B (pasek „Moje aplikacje” w Monolith): `2026-12-02-kokpit-moje-aplikacje-design.md`.

## Po co

Przy każdej nowej aplikacji wygląd robię od zera i wychodzi podobnie. Chcę jedno miejsce z zrzutami własnych aplikacji, zrzutami stron, które mi się podobają, i pojedynczymi elementami (cień, ikona, przycisk, kolor, animacja). Na starcie nowej aplikacji mam z grubsza ustalony kierunek, a element, który mi się spodobał, mogę zapisać i użyć ponownie w każdej chwili.

Realny ból (słowa użytkownika): „za każdym razem muszę od nowa pracować nad wyglądami aplikacji, a koniec końców mają bardzo podobne efekty”.

## Decyzje użytkownika

- **Osobna aplikacja towarzysząca Monolith**, nie karta w Monolith. Nowe repo `~/projects/Brain_7224/DesignOS`, budowane z sesji Monolith (drugi katalog roboczy). Zgoda na zapis w tym repo dotyczy tylko tego projektu.
- **Dane w vaulcie NEXUS**, nie w repo: `Vault/Design/`. Zapisy aplikacji idą wyłącznie tam.
- **Kategorie z „RUBRIC Elements”, wszystkie:** All elements, Layouts, Motion, Infographics, Hero text, 3D objects, Graphics, Icons, Backgrounds, Broll, Sound effects, Music. Broll, Sound effects i Music na razie nieużywane (wideo i muzyka mogą się przydać), nazwy zostają po angielsku jak w filmie; lista ma dać się zmieniać bez zmiany kodu.
- Wygląd wzorowany na obrazkach z filmu: lewy pasek kategorii, siatka kafelków z podglądem, wyszukiwanie.
- **Wpis = opis + paczka do odtworzenia** (zrzut sam nie wystarczy). Układ wpisu zatwierdzony: „tak, wystarczy”.
- Wersja pierwsza: bez modelu wizualnego, bez wideo, bez scrapera.
- Uruchamianie razem z Monolith (etap B). Port **3102**.

## Cele, nie-cele, anty-cele

Cele: dodać wpis w kilka sekund (wklejony zrzut albo wklejona paczka); przejrzeć półkę po kategoriach i wyszukać po tytule i tagach; jednym kliknięciem skopiować wpis „dla Claude”.

Nie-cele (v1): indeks obrazów z opisem przez model, wideo i dźwięk (kategorie są, ale bez odtwarzacza), scraper stron, wtyczka do przeglądarki, silnik design tokenów, piaskownica Reacta, wersjonowanie, wielu użytkowników.

Anty-cele (porażka, nawet jeśli działa): wpis, z którego nie da się nic odtworzyć; aplikacja, która coś zapisuje poza `Vault/Design/`; aplikacja wołająca model (wtedy wchodzi sekcja 6 Kodeksu, BEZP-1..10; świadomie poza v1); bajery bez związku z bólem.

## Gdzie leżą pliki (Vault)

```
Vault/Design/
  categories.yaml        # version: 1, categories: [{id, label}], kolejność = kolejność w pasku
  entries/<id>.md        # jeden wpis
  assets/<id>.<ext>      # obraz podglądu wpisu
```

`id` wpisu: 20 znaków alfanumerycznych (jak w `docs/nexus-vault-formaty-yaml.md`). Pliki edytowalne ręcznie. „All elements” to widok wszystkich wpisów, nie osobna kategoria w pliku. Przy pierwszym uruchomieniu brak `categories.yaml` = aplikacja zapisuje domyślną listę 11 kategorii (bez „All elements”). Pusta kategoria pokazuje „nic tu jeszcze nie ma”.

## Wpis (`entries/<id>.md`)

Frontmatter YAML:

- obowiązkowe: `id`, `title`, `category` (id z `categories.yaml`), `preview` (nazwa pliku w `assets/`), `source` (adres `http(s)://` albo `repo:<projekt>:<ścieżka>` dla własnych aplikacji), `created`;
- `preview` jest obowiązkowy: półka jest wizualna, więc każdy wpis ma obraz (paczkę z kodem dodaję do wpisu, który ma zrzut; moja decyzja);
- opcjonalne (klucz pomijany, gdy brak wartości, nigdy `null`): `tags` (2–4 luźne słowa własne tej aplikacji; to NIE jest słownik `Resources/tags.yaml` Monolith i nic tam nie zapisuję), `install` (komenda instalacji), `tokens` (luźna mapa: kolory, font, cień, radius; bez sztywnego schematu), `needs_code: true` (wpis tylko ze zrzutem, do późniejszego uzupełnienia).

Treść Markdown, wszystkie sekcje opcjonalne: `## Notes` (jedno zdanie: co dokładnie mi się podoba), `## Prompt` (specyfikacja dla AI, np. wklejone „Copy prompt”), `## Code` (blok CSS, Tailwind, TSX lub SVG).

Wpis bez obowiązkowego pola albo z nieznaną kategorią jest pomijany w siatce z licznikiem „pominięto N” (jak kursy w Arsenale); reszta ładuje się dalej. Wpis tylko ze zrzutem: wolno, dostaje znaczek „brak kodu” (z `needs_code` albo bez `## Code` i `## Prompt`).

## Jak dodaje się wpisy

1. **Wklejony zrzut** (schowek) lub przeciągnięty plik → obraz do `assets/`, tytuł z nazwy pliku, kategoria do wyboru.
2. **Wklejona paczka** z serwisu typu 21st.dev („Copy prompt”, „Copy component source”, komenda instalacji) → pola `## Prompt`, `## Code`, `install`.
3. **Zwykła strona:** „Copy styles” z DevTools albo SVG ikony wklejone do `## Code`.
4. **Własna aplikacja:** w `source` wpisuję `repo:<projekt>:<ścieżka>`; kodu nie kopiuję, Claude czyta aktualny plik (kod projektów tylko do odczytu).
5. **Tylko zrzut:** obraz + `## Notes`; opis generuje Claude dopiero na moją prośbę, ręcznie, poza aplikacją.

## Ekrany

- **Siatka:** lewy pasek kategorii (jak na obrazku z filmu), kafelki z podglądem, pole wyszukiwania (tytuł, tagi, `## Notes`), liczba kolumn do wyboru. Wzór: „RUBRIC Generations” i „RUBRIC Elements”.
- **Podgląd wpisu:** duży obraz, pola, sekcje, przyciski kopiowania.
- **Dodaj wpis:** formularz z polem na wklejenie zrzutu.
- Przycisk **„Kopiuj dla Claude”**: do schowka trafia tekst: tytuł, `## Notes`, `tokens`, `## Prompt`, `## Code`, `install`, `source` i pełna ścieżka pliku obrazu (Claude Code może go obejrzeć). Tylko schowek, żadnego wołania modelu. Ścieżkę bezwzględną (WSL) składa serwer z `NEXUS_VAULT_PATH`; w DTO jest tylko nazwa pliku względem `assets/`.

## DTO i trasy (propozycja, wykonawca może dopracować)

- `CategoryDTO`: `id`, `label`. `EntrySummaryDTO` (siatka): `id`, `title`, `category`, `tags`, `previewUrl`, `hasCode`. `EntryDTO` (podgląd): pola wpisu plus `notes`, `prompt`, `code`, `copyText` (gotowy tekst „dla Claude”).
- Trasy: `GET /api/categories`, `GET /api/entries` (opcjonalnie `category`, `q`), `GET /api/entries/[id]`, `POST /api/entries` (zrzut jako plik formularza lub base64 plus pola), `GET /api/assets/[file]`. Edycja i usuwanie wpisu: poza v1 (ręcznie w plikach).

## Architektura i bezpieczeństwo

- Stack jak Monolith (moja decyzja): Next.js 16, React 19, TypeScript, Tailwind 4, Zod, Vitest. Struktura kodu jak w Monolith (`contexts/bc_<nazwa>/` z plikami `router`, `schemas`, `models`, `services`, `repositories`); szczegóły i test architektury zostawiam planowi (moja decyzja: skopiować wzorzec, bez wspólnej biblioteki między repo).
- Zmienna `NEXUS_VAULT_PATH`; zapis tylko pod `Vault/Design/`. Zapis atomowy, odczyt posortowany malejąco po `created`; nieznane klucze we frontmatterze przeżywają zapis.
- Serwer tylko na `127.0.0.1:3102`; to samo zabezpieczenie żądań co w Monolith (`proxy.ts` i `lib/http/localGuard.ts`: obcy `Host` odrzucany, zapisy tylko z tej samej strony; nagłówek `X-Nexus-Client: 1` jako zapasowy wariant dla `curl`). Serwer wiązany jawnie z `127.0.0.1`.
- Obrazy: dozwolone PNG, JPEG, WebP, SVG, GIF; limit rozmiaru 5 MB (moja decyzja); ścieżki walidowane (bez `..`, bez `/` na początku); SVG pokazywany wyłącznie jako obraz (`<img>`), nigdy wstawiany do strony.
- Prywatność: nie wrzucam zrzutów aplikacji z `owner: work` (dane firmowe); aplikacja nie rozpoznaje tego sama, to zasada użytkownika. Vault jest pushowany do gita (timer auto-sync), dlatego **obrazy z `Vault/Design/assets/` są poza gitem** (decyzja użytkownika 2026-12-02): wpis w `.gitignore` repo NEXUS (`Vault/Design/assets/`). Opisy `entries/*.md` i `categories.yaml` synchronizują się normalnie. Kopii zapasowej obrazów w gicie nie ma; kopia ręczna na użytkowniku. Limit rozmiaru obrazu zostaje 5 MB (wpis nie trafia do gita, więc rozrost historii nie grozi; moja decyzja).
- Testy i próbne zapisy tylko na kopii vaulta (`setupTempVault()` w Monolith; w DesignOS własny odpowiednik).

## Rejestr i praca z agentem

Projekt `design-os` w `NEXUS/Vault/Projects/_registry.yaml` (`local_path: ~/projects/Brain_7224/DesignOS`, `owner: personal`) z kartą `index.md`; w repo `CLAUDE.md` z drogowskazem do karty (wzór: Monolith, PR #148).

## Zostawione wykonawcy

Układ plików w `src/`, sposób wklejania obrazu ze schowka, wygląd (system designu aplikacji: `impeccable shape`), format `tokens`.

## Otwarte

- Brak otwartych pytań do użytkownika. Wykonawca dopisuje wpis do `.gitignore` NEXUS i pilnuje, żeby nie powstał przed pierwszym zapisem obrazu (wzorzec: `Vault/Design/assets/`).
