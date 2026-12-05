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
    days: [P, W, S, C, P, S, N] # opcjonalne; pokazywane jako litery dni (puste = nie pokazuj)
    status: active # active | on_demand | paused
    skill: audyt-workspace # opcjonalne: slug skilla, z którego liczymy tokeny
    model: false # true = rutyna woła model; bez `skill` tokeny są wtedy „nieznane”
    note: timer systemd `nexus-sync.timer`
```

Wpis bez poprawnych `id`, `name`, `kind` albo `status` jest pomijany (licznik „pominięto N”); reszta listy się ładuje. Nieznane pola ignorowane.

## Tokeny: trzy stany (nie zgadujemy)

- **Liczba** (np. `854,8k tok/tydz.`): rutyna z `skill` (rejestr) albo przypomnienie, którego `hint` zaczyna się od `/<slug>`; wartość to
  `tokensPerWeek` tego skilla z istniejącego `getSkillsUsage` (okno 7 dni; spec widoku Skille).
- **„bez modelu”**: `model: false` (wpisane świadomie) oraz wbudowane „Szlify skilli” (nie woła modelu).
- **„—” (nieznane)**: `model: true` bez `skill`, albo przypomnienie bez `/<slug>` w `hint` (nie wiemy, czy i co użytkownik uruchamia).
  Podpowiedź przy najechaniu tłumaczy, dlaczego nieznane. Suma tokenów w nagłówku liczy tylko wiersze z liczbą.

## Architektura

- Kontekst `bc_map`, pięć plików. `repositories.ts`: czytnik `Routines/routines.yaml` (jedyny dostęp do vaulta). `services/routines.ts`: składa wiersze
  ze źródeł (woła `bc_reminders` `services`, własny `getSkillsUsage`, stałą „Szlify skilli”), liczy tokeny i status, filtruje po `status`/sortuje po stronie
  klienta. `schemas.ts`: zod i DTO `RoutineDto { id, name, kind, schedule, days|null, status, tokens: { state: "count"|"none"|"unknown", perWeek?: number }, source: "reminder"|"builtin"|"registry", note? }`
  oraz `{ routines, skipped, totalTokensPerWeek }`. `router.ts` + `app/api/map/routines/route.ts` (tylko re-eksport): `GET /api/map/routines` (+ `refresh=1`).
- UI: `src/features/map/orb/RoutinesView.tsx` (+ style w `orb.css`), importuje z kontekstu tylko `schemas`. `KnowledgeMap.tsx`: czwarty przycisk w grupie;
  widok jest trybem sceny jak „Skille” (ten sam mechanizm zapadania kropek; widoki wzajemnie się wykluczają, `Escape` i ponowny klik wracają do mapy).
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
