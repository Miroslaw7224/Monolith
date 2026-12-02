# Uruchamianie aplikacji z Monolith (etap 2)

Data: 2026-12-02. Status: do akceptacji. Poprzedni etap: `2026-12-02-zakladki-aplikacji-design.md` (PR #161). Etap 2 dzieli się na dwa kroki, każdy z własnym planem i PR: **2-1** serwery webowe (Portfolio, Gen Podsum AI), **2-2** Czytnik (okno Windows jako administrator). Ten dokument opisuje oba; plan 2-2 powstaje po spike'u opisanym niżej.

## Po co

Portfolio nie ma jak się włączyć: jego serwer (port 8000) trzeba odpalać ręcznie w terminalu. Z Gen Podsum AI jest tak samo. Czytnik to okno Windows, które odpalam osobno i do dyktowania muszę uruchamiać jako administrator. Chcę wszystko włączać z Monolith jednym kliknięciem.

## Decyzje użytkownika

- Aplikacje webowe **startują po kliknięciu** (nie razem z Monolith), tak jak Gen Podsum AI.
- **Zamknięcie zakładki zatrzymuje serwer** (decyzja użytkownika).
- **Komenda startu leży w `Vault/Apps/apps.yaml`** (nowa aplikacja bez zmiany kodu). Komendę widać w zakładce przed kliknięciem „Uruchom”; start tylko po moim kliknięciu.
- Czytnik to okno Windows, nie zakładka; potrzebuje administratora (Windows pyta o zgodę, klikam „Tak”).

## Zakres 2-1 (serwery webowe)

- Zakładka nieuruchomionej aplikacji dostaje przycisk **„Uruchom”**, pod komendą i katalogiem. Klik startuje serwer w tle; zakładka pokazuje „uruchamianie…” i sama ładuje ramkę, gdy port zacznie słuchać (sprawdzanie co ok. 2 s, limit 90 s; po limicie komunikat i ostatnie linie wyjścia procesu, maks. 10).
- **Zamknięcie zakładki zatrzymuje serwer, ale tylko taki, który uruchomił Monolith** (moja decyzja). Design OS (start z ikony) i serwer, który włączyłem ręcznie w terminalu, zostają włączone.
- Kropka „działa/nie działa” jak dziś (port słucha). Do `AppDTO` dochodzi `startedByMonolith: boolean` (UI wie, czy zamknięcie zakładki ma wołać zatrzymanie) oraz stan `starting` w statusie startu.
- Zatrzymanie = SIGTERM do **całej grupy procesów** (`start.sh` Gen Podsum AI trzyma backend i frontend); po 5 s SIGKILL, jeśli grupa nadal żyje (moja decyzja).
- Zamknięcie okna Monolith zatrzymuje też procesy, które uruchomił (moja decyzja: rejestr w pamięci i sprzątanie przy SIGTERM/wyjściu serwera; szczegóły techniczne w planie).

## Format `apps.yaml` (zmiana względem etapu 1)

`start` przestaje być tekstem „komenda w katalogu”. Nowe pola, wszystkie opcjonalne:

- `dir`: katalog roboczy, `~/...` lub ścieżka bezwzględna (musi istnieć i leżeć w `~/projects`; walidacja jak w `lib/git/repo-path.ts`).
- `start`: sama komenda, np. `npm start`, `bash start.sh`.
- (2-2) `kind: window`, `exe`, `admin`, `process` (zob. niżej). Brak `kind` = `web`.

Wpis z `start` bez `dir` jest nieuruchamialny (tylko wyświetla komendę jak w etapie 1). Trzy istniejące wpisy w `NEXUS/Vault/Apps/apps.yaml` (Design OS, Gen Podsum AI, Portfolio) przepisuję na nowy format razem z wdrożeniem; opis w `docs/nexus-vault-formaty-yaml.md`.

## Bezpieczeństwo (to jest nowość: Monolith zaczyna uruchamiać programy)

- **UI nigdy nie wysyła komendy.** `POST /api/apps/{id}/start` i `/stop` dostają tylko `id`; serwer sam czyta wpis z `apps.yaml` i tylko aplikacje z listy da się uruchomić.
- Start tylko po kliknięciu; trasy zmieniające stan chroni istniejący strażnik (`proxy.ts`: lokalny Host, `X-Nexus-Client`).
- Komenda widoczna w zakładce przed kliknięciem. `dir` walidowany; komenda uruchamiana przez `bash -lc` w tym katalogu, ze zmiennymi środowiska procesu Monolith.
- Uruchomienie programu zapisuje pliki w katalogu aplikacji (np. `.next`, `node_modules`): to normalna praca tych aplikacji i świadoma decyzja; Monolith sam nic tam nie edytuje, a zapisy samej aplikacji dalej idą wyłącznie do `Vault/`.
- Kod nie woła modelu (BEZP-1..10 nie dotyczy).
- Dwa uruchomienia tej samej aplikacji naraz: drugi `start` przy trwającym starcie lub działającym porcie zwraca stan bez nowego procesu.

## Struktura (do potwierdzenia planem)

- **`lib/launch/`** (nowy; `child_process` tylko tu): uruchamianie grupy procesów, rejestr w `globalThis` (przeżywa przeładowanie dev), zatrzymanie grupy, bufor ostatnich linii wyjścia, walidacja `dir`. **Dodanie `lib/launch/` do listy katalogów z `child_process` w teście architektury (`tests/unit/architecture.static.test.ts`) i w `CLAUDE.md` to osobny commit** (reguła repo: zmiany testu nigdy razem z kodem; wymaga mojej zgody przy akceptacji tego specu).
- `bc_apps`: `models` (`dir`, `start`, `kind`), `repositories` (odczyt pól), `services` (`startApp(id)`, `stopApp(id)`, status startu; woła `lib/launch`), `router` + `schemas` (DTO, `startedByMonolith`, stan startu), trasy `app/api/apps/[id]/start` i `.../stop` jako re-eksporty.
- UI (`src/features/app-tabs/`): przycisk „Uruchom”, stan „uruchamianie…”, komunikat błędu z ostatnimi liniami; zamknięcie zakładki woła `stop`, gdy `startedByMonolith`. Teksty w i18n PL/EN.

## Zakres 2-2 (Czytnik): WYKLUCZONY

**Decyzja użytkownika (2026-12-02): Czytnik zostaje osobną aplikacją Windows, bez integracji z Monolith.** Powody: to okno natywne, które nie wejdzie w zakładkę (ramka przeglądarki), a jego dyktowanie ma wpisywać tekst także do okien administratora, więc działa jako osobny program. Etap 2-2 nie powstaje, a poniższy opis zostaje tylko jako zapis rozważanego kierunku.

Spike z 2026-12-02 (informacja na później): `Start-Process -Verb RunAs` z WSL uruchomił `Czytnik.exe` ze ścieżki `\\wsl.localhost\...` z oknem zgody (UAC), więc podniesienie uprawnień ze ścieżki WSL działa.

- Czytnik w „Moje aplikacje” to ikona **bez zakładki**: klik uruchamia okno (nie ma ramki). Zamykam go jak zwykłe okno.
- Uruchomienie z WSL: PowerShell z `Start-Process -FilePath <exe> -Verb RunAs` (ścieżka `powershell.exe` jak w `lib/ports/windows.ts`). Stan „działa”: proces `Czytnik.exe` na liście procesów Windows (nie port).
- **Ryzyko do sprawdzenia przed planem 2-2:** `Czytnik.exe` leży w systemie plików WSL (`\\wsl.localhost\Ubuntu\home\miro7224\projects\Czytnik`). Windows może odmówić podniesienia uprawnień dla programu na ścieżce sieciowej/UNC. Spike: ręcznie wywołać polecenie z WSL i sprawdzić, czy pojawia się okno zgody i Czytnik działa. Jeśli nie, 2-2 wymaga innego rozwiązania (np. kopia exe na dysku Windows) i wraca do mnie do decyzji.
- Dyktowanie wymaga administratora; `admin: true` w apps.yaml. Zmian w kodzie Czytnika nie ma.

## Nie-cele

- Restart, logi na żywo, zatrzymywanie aplikacji z paska poza zamknięciem zakładki.
- Start przy uruchomieniu Monolith (poza istniejącym Design OS).
- Uruchamianie czegokolwiek spoza `apps.yaml`; edycja listy w UI.
- Zmiany w kodzie osadzanych aplikacji.

## Anty-cele

- Start, który zawiesza Kokpit lub Monolith (wszystko asynchroniczne, limit czasu).
- Zabicie procesu, którego Monolith nie uruchomił.
- Sieroty: procesy działające po zamknięciu Monolith.

## Testy (kierunek)

Jednostkowe: walidacja `dir`; rejestr (start, drugi start bez duplikatu, stop tylko własnych); zatrzymanie grupy (SIGTERM, potem SIGKILL); mapowanie stanów w `services`; `repositories` z nowymi polami; trasy (nieznane `id` → 404, stop procesu nie uruchomionego przez Monolith → bez zabijania). Komponent: „Uruchom”, „uruchamianie…”, błąd, zamknięcie zakładki woła `stop` tylko przy `startedByMonolith`. Na żywo (spike, jak w etapie 1): Portfolio start → ramka → zamknięcie zakładki → port wolny; Gen Podsum AI: obie części (3000 i 5001) znikają.

## Co zostaje wykonawcy

Nazwy plików i funkcji, dokładny mechanizm sprzątania przy wyjściu serwera Next, wygląd przycisku i komunikatów.
