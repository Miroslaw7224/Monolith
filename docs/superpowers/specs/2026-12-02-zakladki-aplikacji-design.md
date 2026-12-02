# Zakładki aplikacji w oknie Monolith (etap 1)

Data: 2026-12-02. Status: do akceptacji. Wcześniejsze etapy: `2026-12-02-design-os-design.md` (A), `2026-12-02-kokpit-moje-aplikacje-design.md` (B). Ten etap dotyka Monolith (UI), więc dostaje własny spec, plan i PR.

## Po co

Mam kilka własnych aplikacji uruchamianych lokalnie i szukam ich za każdym razem osobno (inne okno przeglądarki, inny terminal). Chcę mieć je w jednym miejscu: otwarty Monolith, klik w aplikację, a ona otwiera się w tym samym oknie jako zakładka.

## Decyzje użytkownika

- Aplikacje otwierają się **jako zakładki w oknie Monolith**, nie w osobnej przeglądarce.
- Najpierw tylko **strony** (etap 1): Design OS (3102), Gen_Podsum_AI (front 3000), Portfolio (lokalnie 8000). Uruchamianie aplikacji i Czytnik (okno Windows, wymaga administratora do dyktowania) to **etap 2**, osobny spec.
- Zakładki **nie są pamiętane** po zamknięciu Monolith: start zawsze od samego Kokpitu („czysto”).

## Zakres etapu 1

- Pasek zakładek na górze obszaru treści: stała zakładka „Monolith” (dotychczasowy interfejs, bez zmian) i obok zakładki otwartych aplikacji.
- Klik ikony aplikacji (rząd „Moje aplikacje” na Kokpicie) **otwiera ją w nowej zakładce** zamiast w Chrome; gdy zakładka tej aplikacji już jest, przełącza na nią (moja decyzja: jedna zakładka na aplikację).
- Zakładkę można zamknąć (x). Zamknięcie usuwa ramkę (aplikacja traci stan strony; moja decyzja: prostota ponad zachowanie stanu).
- Zakładka aplikacji ładuje jej `url` w ramce (`iframe`). Zakładka, która nie jest aktywna, zostaje w pamięci (ukryta), żeby przełączanie nie przeładowywało strony (moja decyzja).
- Wpisy w `Vault/Apps/apps.yaml`: dopisanie Gen_Podsum_AI (`http://127.0.0.1:3000`, port 3000) i Portfolio (`http://127.0.0.1:8000`, port 8000) po sprawdzeniu, że ramka działa; format rozszerzony tylko o opcjonalne pole `start` (`docs/nexus-vault-formaty-yaml.md`).
- Gdy aplikacja nie działa (szara kropka): dziś `AppsRow` ma `disabled={!app.running}`, więc to **zmieniamy** (przycisk klikalny zawsze); klik otwiera zakładkę i pokazuje w zakładce czytelny komunikat „nie działa” z jej komendą startu zamiast pustej ramki (moja decyzja; komenda startu w etapie 1 to tekst w komunikacie, np. `bash start.sh` w `~/projects/Gen_Podsum_AI`, trzymany w nowym opcjonalnym polu `start` wpisu, który Monolith tylko wyświetla, nigdy nie uruchamia).

## Nie-cele

- Uruchamianie procesów z Monolith i Czytnik (etap 2).
- Zapamiętywanie zakładek między uruchomieniami, układanie zakładek przeciągnięciem, kilka zakładek tej samej aplikacji.
- Zakładki dla stron zewnętrznych (np. Portfolio na GitHub Pages): `apps.yaml` dopuszcza tylko `127.0.0.1` i `localhost`; link zewnętrzny zostaje jak dziś (Chrome).
- Zmiany w kodzie osadzanych aplikacji (kod projektów wolno tylko czytać).

## Anty-cele

- Ramka, która osłabia ochronę Monolith: osadzany ma być **wyłącznie** adres z `apps.yaml` (walidowany przez `bc_apps`: tylko `http(s)` na `127.0.0.1`/`localhost`); UI nie przyjmuje dowolnego adresu.
- Rząd „Moje aplikacje” lub Kokpit, który przestaje działać, gdy jakaś aplikacja jest wyłączona.
- Pasek zakładek, który zabiera skróty `Alt+1…9`/`Alt+0`, `Ctrl+K` albo przechwytuje klawisze, gdy fokus jest w osadzonej aplikacji (skróty Monolith mogą wtedy nie działać; to akceptowane, bo ramka ma własny fokus).

## Struktura (do potwierdzenia planem)

- **Backend bez nowych plików:** `contexts/bc_apps` ma już `url` i `port` (wpis z vaulta), a `running` dokłada `services` (`AppStatus`). Jedyna zmiana: opcjonalne pole `start` (tekst) w `models`, `repositories`, `schemas` (`AppDTO`) i opis w `docs/nexus-vault-formaty-yaml.md`. Trasa `GET /api/apps` bez zmian poza dodatkowym polem.
- **UI** (`src/**`, import z kontekstu tylko `schemas`): stan zakładek (lista otwartych `id`, aktywna) trzymany w pamięci w `src/App.tsx` lub małym hooku obok niego. Pasek obejmuje **cały shell** (nie tylko Kokpit): leży nad treścią każdej karty, obok `CardRail`; zakładka aplikacji zastępuje wtedy treść karty, a „Monolith” wraca do aktywnej karty (do dopracowania w planie po przeczytaniu układu `App.tsx:111–141`); nowy komponent paska zakładek i komponent zakładki z ramką w `src/features/` (np. `app-tabs/`). `AppsRow` zamiast `openExternal` woła funkcję „otwórz zakładkę”.
- Ramka: `<iframe src={url}>` z `title`, atrybutem `allow="clipboard-write"` (Design OS i Gen_Podsum_AI kopiują do schowka), reszta tylko jeśli próba pokaże potrzebę. `sandbox` z `allow-scripts allow-same-origin allow-forms allow-downloads allow-popups`, **bez** `allow-top-navigation`, żeby osadzona strona nie podmieniła okna Monolith (propozycja pomocnika `agy`; plan potwierdza, że nic się nie psuje, np. wybór plików).
- Teksty w i18n PL i EN (test parytetu kluczy). Makieta karty w `docs/mockups/karty/cards/` aktualizowana razem ze zmianą (pasek zakładek na makiecie Kokpitu).

## Ryzyka do sprawdzenia na początku planu (spike, nie założenie)

1. **Czy ramka w ogóle się załaduje** dla Design OS, Gen_Podsum_AI (serwer dev CRA) i Portfolio (`serve`): nagłówki `X-Frame-Options`/`frame-ancestors` nie powinny blokować, ale trzeba to zobaczyć w przeglądarce. W razie blokady: zmiana po stronie tej aplikacji to osobna decyzja (kod projektów tylko do odczytu), a ta aplikacja zostaje na otwieraniu w Chrome.
2. **Gen_Podsum_AI woła backend na 5001** z frontu na 3000: z ramki w Monolith (3101) pochodzenie strony nadal to 3000, więc CORS bez zmian; do potwierdzenia.
3. **Strażnik `proxy.ts`/`localGuard` w Design OS** (taki sam jak w Monolith) wymaga `Sec-Fetch-Site: same-origin` dla zapisów. `agy` podejrzewał 403 w ramce; moja ocena: zapis robi sama osadzona strona na swój własny adres, więc to `same-origin` i powinno działać. Spike ma to potwierdzić testem zapisu (np. dodanie wpisu w Design OS w ramce). Gdyby jednak były 403, zmiana w Design OS to osobna decyzja. Do tego `proxy.ts` Monolith (`checkRequest`) dotyczy tylko żądań do Monolith; ramki z innych portów go nie omijają ani nie psują (do potwierdzenia testem na dev 3100).
4. Okno Monolith to okno przeglądarki w trybie aplikacji: ramka dostaje tylko prostokąt treści, miejsce na pasek tytułu okna (zielone na zrzucie) zostaje poza zasięgiem strony. Pasek zakładek jest więc **pod** nim, nad treścią.

## Testy (kierunek, szczegóły w planie)

Jednostkowe: stan zakładek (otwórz, przełącz na istniejącą, zamknij, zamknięcie aktywnej wraca do poprzedniej lub Monolith); `repositories` bc_apps z polem `start`; i18n parytet. Komponent: klik w ikonę otwiera zakładkę, szara kropka pokazuje komunikat. E2E (Playwright, port 3199, tymczasowy vault): otwarcie i zamknięcie zakładki z atrapą aplikacji na lokalnym porcie.

## Co zostaje wykonawcy

Nazwy plików i komponentów, wygląd paska (spójny z `cards.css`), dokładna lista `allow` ramki, tekst komunikatów.
