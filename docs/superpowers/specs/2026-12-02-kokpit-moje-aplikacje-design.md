# Kokpit: pasek „Moje aplikacje” (etap B)

Data: 2026-12-02. Status: wdrożone w PR (plan: `docs/superpowers/plans/2026-12-02-kokpit-moje-aplikacje.md`). Etap A (sama aplikacja): `2026-12-02-design-os-design.md`. Ten etap dotyka Monolith, więc dostaje własny spec, plan i PR.

## Po co

Mam kilka własnych aplikacji (na razie jedna: Design OS, port 3102). Chcę je otwierać z Monolith jednym kliknięciem, bez szukania adresów i terminali.

## Decyzje użytkownika

- Na Kokpicie, pod datą i linią „N spotkań dziś”, rząd **„Moje aplikacje”** z ikonkami; na razie jedna.
- Klik w ikonę **otwiera adres** w przeglądarce. Monolith niczego nie uruchamia.
- Aplikacje startują **razem z Monolith**: skrypt startowy ikony z pulpitu (`scripts/prod/`) odpala także Design OS.

## Zakres

Dodaje się: lista aplikacji w vaulcie, odczyt statusu (kropka: zielona = port słucha, szara = nie), pasek na Kokpicie, otwieranie adresu w głównym Chrome (istniejący mechanizm `lib/browser`, `contexts/bc_browser`, PR #97), start Design OS w skrypcie prod.

Nie-cele: uruchamianie procesów z aplikacji Monolith (wymagałoby `child_process` poza listą dozwolonych miejsc i osobnej zgody), zatrzymywanie aplikacji, edycja listy w UI (lista edytowana ręcznie lub przez agenta), start przy `npm run dev` (dev uruchamiam osobno).

Anty-cele: pasek, który pisze poza `Vault/`; start aplikacji, który psuje start Monolith (brak Design OS na dysku nie może przerwać startu).

## Dane (moja decyzja co do nazwy i pól)

`Vault/Apps/apps.yaml`: `version: 1`, lista `apps` z polami `id`, `name`, `url` (tylko `http(s)://` na `127.0.0.1` lub `localhost`), `port`, `icon` (krótki znak lub emoji; obraz poza zakresem), `created`. `bc_apps` tylko **czyta** ten plik (lista edytowana ręcznie lub przez agenta), więc zapis atomowy nie dotyczy tego etapu; wpis bez wymaganych pól jest pomijany z licznikiem, jak w innych plikach (`docs/nexus-vault-formaty-yaml.md`). Pierwszy wpis: Design OS, `http://127.0.0.1:3102`, port 3102; wpis dopisuję ręcznie po powstaniu aplikacji i opisuję w `docs/nexus-vault-formaty-yaml.md`.

## Struktura (do potwierdzenia planem)

Nowy kontekst `contexts/bc_apps/` z pięcioma plikami (`router`, `schemas`, `models`, `services`, `repositories`). Status portu: `lib/ports/` robi dziś pełny skan WSL i Windows (PowerShell, do 8 s), za ciężki na odświeżanie Kokpitu. Moja decyzja: nowa mała funkcja w `lib/ports/` sprawdzająca jeden port próbą połączenia TCP z `127.0.0.1:<port>` (limit ok. 300 ms); aplikacje działają w WSL, więc to wystarcza. `services` bc_apps woła ją, a nie odwrotnie. Otwarcie adresu: istniejący `POST /api/browser/open` i serwis `bc_browser` (`normalizeHttpUrl` przepuszcza adresy `http(s)://`, także lokalne), bez zmian. UI w `src/features/` importuje tylko `schemas`. Trasa `app/api/apps/route.ts` to re-eksport handlera. Zmiana testu architektury, jeśli będzie potrzebna, to osobny commit.

DTO i trasy: `AppDTO` (`id`, `name`, `url`, `icon`, `running`), `GET /api/apps` (lista ze statusem; brak pliku = pusta lista).

## Kokpit (UI)

Pod nagłówkiem (data, „N spotkań dziś”, zegar, „Zamknij dzień”) wąski rząd: etykieta „Moje aplikacje”, ikonki w rzędzie (miejsce na wiele), nazwa przy ikonie lub w podpowiedzi, kropka stanu. Szara kropka: ikona nieaktywna (klik nic nie robi, żeby nie otwierać pustej strony z błędem połączenia) i podpowiedź „nie działa: uruchom z ikony Monolith” (moje decyzje; teksty w i18n PL i EN, test parytetu kluczy). Samoodświeżanie statusu jak reszta Kokpitu (PR #94). Wygląd sprawdzam na dev 3100, tylko odczyt; makieta karty w `docs/mockups/karty/cards/01-kokpit.html` aktualizowana razem ze zmianą.

## Start razem z Monolith

`scripts/prod/start-prod.sh` po starcie Monolith odpala także Design OS z jego repo (`~/projects/Brain_7224/DesignOS`), jeśli katalog istnieje; brak katalogu lub błąd Design OS tylko loguje ostrzeżenie. Uruchomienie bezpośrednio przez Next, tak jak robi to Monolith (`next start -p 3102 -H 127.0.0.1`), nie przez `npm start`, żeby port i adres na pewno dotarły do Next i serwer nie słuchał na wszystkich interfejsach. Wspólny start, wspólny koniec: zamknięcie Monolith zatrzymuje też Design OS (moja decyzja). Skrypt ma blokadę `flock` na deskryptorze 9, jeden `SERVER_PID` w pułapce `EXIT` i pomija blok startu w stanie `monolith`; plan musi to uwzględnić (proces Design OS w tle bez dziedziczenia deskryptora 9, własny PID sprzątany w pułapce, start także wtedy, gdy Monolith już działa). Zasady produkcyjnego wariantu Design OS (osobny worktree jak `Monolith-prod`, czy start prosto z repo) ustala plan; moja propozycja: na start prosto z repo, bez worktree, bo to narzędzie osobiste. Szczegóły `scripts/prod/CLAUDE.md` do zaktualizowania.

## Zostawione wykonawcy

Dokładna kolejność startu i obsługa wyłączenia obu procesów razem, wygląd ikonki i kropki, kształt DTO i trasy.

## Zależność

Etap B ma sens po etapie A (jest co otworzyć). Można zrobić wcześniej tylko szkielet z jednym wpisem, ale kropka będzie wtedy szara.
