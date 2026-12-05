# Widok „Rutyny” w Mapie: wszystkie automatyzacje i sprawdzenia cykliczne w jednym miejscu

## Po co i dlaczego

Rzeczy, które dzieją się samo albo cyklicznie (przypomnienia, timer synchronizacji NEXUS, haki Claude Code, zadanie dzienne „Szlify skilli”,
audyty uruchamiane ręcznie), są rozproszone po plikach, konfiguracji systemu i skillach. Użytkownik nie ma jednego obrazu: co działa, jak często,
co jest wstrzymane i **ile tokenów to kosztuje**. Cel: widok tylko do odczytu, który to pokazuje i pozwala zauważyć rutynę, która zjada tokeny
albo przestała być potrzebna. Wzór wizualny: zrzuty użytkownika z innej aplikacji (lista z filtrami, dni tygodnia, sortowanie, tokeny na tydzień).

## Cele, nie-cele, anty-cele

- **Cele:** (1) jedna lista wszystkich znanych rutyn z filtrami Aktywne / Na żądanie / Wstrzymane / Wszystkie i sortowaniem; (2) przy każdej rutynie
  jawne tokeny na tydzień; (3) nowa rutyna pojawia się na liście bez zmian w kodzie (wpis w rejestrze albo przypomnienie).
- **Nie-cele (v1):** uruchamianie, wstrzymywanie i edycja rutyn z widoku; oś tygodnia z ikonami godzin (zrzut 2; ewentualnie osobny etap);
  automatyczne wykrywanie timerów systemowych i haków (odrzucone przez użytkownika: opcja 2); koszt w dolarach.
- **Anty-cele:** widok, który udaje wiedzę („bez modelu: 0” przy rutynie, o której nie wiemy); zapis do vaulta z widoku; wolne otwarcie Mapy
  (dane dopiero po wejściu w widok, jak „Skille”).

## Decyzje użytkownika

1. Nowy przycisk „Rutyny” w grupie przycisków Mapy: `3D Orb | 2D Map | Skille | Rutyny` (przed przełącznikiem „Ruch”).
2. Rejestr ręczny: plik w vaulcie z rutynami, których aplikacja sama nie widzi; przypomnienia i „Szlify skilli” dołączają się automatycznie.
3. Tokeny na tydzień przy każdej rutynie, która zużywa tokeny (wymaganie z etapu 3).

## Źródła wierszy (moja decyzja, do sprawdzenia)

| Źródło                    | Skąd                                                                  | Status          |
| ------------------------- | --------------------------------------------------------------------- | --------------- |
| Przypomnienia cykliczne   | `bc_reminders` `services.listReminders()`                             | zawsze Aktywne  |
| Szlify skilli (wbudowana) | stała w kodzie `bc_map` (zadanie dzienne z `2026-12-05-uwagi-skilli`) | Aktywne         |
| Rejestr                   | `Routines/routines.yaml` przez `repositories` `bc_map` (format niżej) | z pola `status` |

### Format `Routines/routines.yaml` (wpis dodaje agent na prośbę „dodaj rutynę”, aplikacja nic nie zapisuje)

```yaml
version: 1
routines:
  - id: nexus-sync # unikalne, małe litery, cyfry i myślniki
    name: Synchronizacja NEXUS
    kind: system # app | system | hook | skill
    schedule: co 5 minut # tekst do pokazania; wolny
    days: [mon, tue, wed, thu, fri, sat, sun] # opcjonalne; kody niezależne od języka, UI pokazuje skróty w bieżącym języku (Pn Wt Śr Cz Pt Sb Nd / Mon Tue …); wartość spoza listy pomijana
    status: active # active | on_demand | paused
    skill: audyt-workspace # opcjonalne: slug skilla, z którego liczymy tokeny
    model: false # true = rutyna woła model; bez `skill` tokeny są wtedy „nieznane”
    note: timer systemd `nexus-sync.timer`
```

Wpis bez poprawnych `id`, `name`, `kind` albo `status` jest pomijany (licznik „pominięto N”); reszta listy się ładuje. Nieznane pola ignorowane.

### Mapowanie źródeł na pola wiersza (moje decyzje)

- **Przypomnienie:** `kind: "reminder"`, `schedule` = „co N dni/tyg./mies.” z `every`, `days: null`, `note`: „następne: RRRR-MM-DD” z `next`.
- **Szlify skilli (stała):** `kind: "app"`, `schedule`: „przy pierwszym otwarciu aplikacji danego dnia”, `days: null`, tokeny „bez modelu”.
- **Wpis rejestru:** pola jak w pliku; `source: "registry"`.
- **Id wierszy** mają prefiks źródła: `reminder:<id>`, `registry:<id>`, `builtin:szlify-skilli` (brak kolizji między plikami).
- **Teksty `schedule` i `note`:** serwis zwraca dane (np. `{ every: { n, unit }, next }`, `scheduleKey`), a UI składa tekst przez i18n PL/EN; w rejestrze pole
  `schedule` jest wolnym tekstem użytkownika i pokazuje się bez tłumaczenia.
- **Skill z `hint`:** pierwszy token `hint` pasujący do `^/([a-z0-9][a-z0-9:-]*)$` (dopuszcza `plugin:skill`) daje nazwę; reszta `hint` jest ignorowana.
- **Dopasowanie do `getSkillsUsage`:** po `slug` (skille Arsenału), a gdy skill jest spoza Arsenału (`slug: null`, np. wtyczka), po `name`.
- **Domyślne sortowanie** po tokenach: najpierw liczby malejąco, potem „bez modelu”, na końcu „—”.
- Dopisać format `Routines/routines.yaml` do `docs/nexus-vault-formaty-yaml.md` (część wdrożenia).

## Tokeny: trzy stany (nie zgadujemy)

- **Liczba** (np. `854,8k tok/tydz.`): rutyna z `skill` (rejestr) albo przypomnienie, którego `hint` zaczyna się od `/<slug>`; wartość to
  suma `tokens` tego skilla z `getSkillsUsage(7)` w serwisie (okno 7 dni, więc to już tokeny na tydzień; `tokensPerWeek` z `schemas.ts` jest tylko w mapperze DTO,
  a `services` nie importuje `schemas`). Skill bez użyć w 7 dniach (albo nieobecny w logach) daje **0**, nie „—”: wiemy, że rutyna jest powiązana ze skillem.
- **„bez modelu”**: `model: false` (wpisane świadomie; **wygrywa** nad `skill`, gdy oba są w wpisie) oraz wbudowane „Szlify skilli” (nie woła modelu).
- **„—” (nieznane)**: `model: true` bez `skill`, wpis bez pola `model` i bez `skill`, albo przypomnienie bez `/<slug>` w `hint` (nie wiemy, czy i co użytkownik uruchamia).
  Podpowiedź przy najechaniu tłumaczy, dlaczego nieznane.
- **Suma w nagłówku** liczy każdy skill raz (unikalne skille po nazwie), bo kilka rutyn może wskazywać ten sam skill; wiersze „—” i „bez modelu” nie wchodzą do sumy.
- **Zły YAML rejestru** (błąd składni) pomija tylko rejestr i daje ostrzeżenie na liście; przypomnienia i „Szlify skilli” nadal się pokazują.

## Architektura

- Kontekst `bc_map`, pięć plików. `models.ts`: typy wewnętrzne (wiersz rutyny, wpis rejestru). `repositories.ts` (istniejący plik, nie nowy podplik, bo test
  architektury ogranicza dostęp do `vault-fs`): czytnik `Routines/routines.yaml`. `services/routines.ts` (+ re-eksport w `services/index.ts`): składa wiersze
  ze źródeł (woła `bc_reminders` `services`, własny `getSkillsUsage`, stałą „Szlify skilli”), liczy tokeny i status, filtruje po `status`/sortuje po stronie
  klienta. `schemas.ts`: zod i DTO `RoutineDto { id, name, kind, schedule, days|null, status, tokens: { state: "count"|"none"|"unknown", perWeek?: number }, source: "reminder"|"builtin"|"registry", note? }`
  oraz `{ routines, skipped, totalTokensPerWeek }`. `router.ts` + `app/api/map/routines/route.ts` (tylko re-eksport): `GET /api/map/routines` (+ `refresh=1`).
- UI: `src/features/map/orb/RoutinesView.tsx` (+ style w `orb.css`), importuje z kontekstu tylko `schemas`. `KnowledgeMap.tsx`: czwarty przycisk w grupie.
  **Rutyny to osobny widok, niezależny od „Skille” (decyzja użytkownika):** własny stan (`routinesView`), własne stany montowania i animacji wyjścia, własna klasa CSS
  (`.orb--routines`) i własny widok; kod „Skille” zostaje nietknięty poza koniecznym minimum. Widoki się wykluczają: otwarcie jednego zamyka drugi; `Escape`,
  ponowny klik i wybór „Projekty” wracają do mapy. Rutyny zamykają to samo co „Skille” (3D/2D, notatkę, heks) i też ukrywają grupę układu 2D w `OrbToolbar`.
  Efekt zapadania kropek może używać istniejącego `setSkillsMode` (ten sam tryb sceny), o ile nie zmienia to zachowania „Skille”. Istniejące testy „Skille” zostają
  zielone; test paska `OrbToolbar.test.tsx` (dziś dokładnie trzy przyciski) zmienia się na cztery: to jedyna dozwolona zmiana istniejącego testu, osobnym commitem.
  i18n PL i EN (test parytetu), mock danych dla e2e.
- Brak zapisu do vaulta w aplikacji: BEZP nie dotyczy (bez modelu). Zmian w teście architektury w jednym commicie z kodem nie robimy.

## Plik początkowy rejestru (zapis do prawdziwego vaulta, osobna zgoda przy wdrożeniu)

Zalążek wpisów, które znamy z maszyny: `nexus-sync` (timer systemd, co 5 minut, `model: false`) i hak `block-oneshot-helpers` (`kind: hook`, na zdarzenie przed
poleceniem Bash, `model: false`). Wpisy tworzy agent po zgodzie użytkownika; kod widoku nie zapisuje niczego.

## Weryfikacja

- Test jednostkowy `services/routines` na `setupTempVault()`: scalanie trzech źródeł, trzy stany tokenów (liczba / bez modelu / nieznane), wpis rejestru bez
  `id` pominięty, brak pliku rejestru nie psuje listy, suma pomija „nieznane”.
- Test widoku: filtry i sortowanie, napisy tokenów, pusta lista.
- Ocena wyglądu na żywo na dev 3100 z prawdziwym vaultem (tylko odczyt).

## Co zostaje wykonawcy

Nazwy plików i kluczy i18n, dokładny układ wiersza, ikony rodzajów rutyn, sortowania domyślne (propozycja: Aktywne, wg tokenów malejąco).

## Otwarte (dla użytkownika po lekturze)

Brak: decyzje powyżej są jego. Moje wybory do sprawdzenia: trzy stany tokenów, „Szlify skilli” jako stała w kodzie, brak osi tygodnia w v1.
