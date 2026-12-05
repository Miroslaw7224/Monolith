# Uwagi do skilli: Claude sam zgłasza słabe punkty, Monolith zamienia je w zadanie

## Po co i dlaczego

Gdy podczas pracy skill zawodzi (nieaktualny krok, luka, konflikt z `CLAUDE.md`), dziś wiem o tym tylko ja, w ścianie
tekstu, i uwaga ginie. Użytkownik poprawia skille od ręki, gdy zgłoszenie jest jawne, ale przy dużej liczbie zadań
łatwo je przeoczyć. Cel: każdy odkryty słaby punkt skilla trafia na listę, którą użytkownik widzi w Kokpicie, i jest
przeglądany wspólnie (skill `skill-refinement`), a skill po tym lepszy.

## Cele, nie-cele, anty-cele

- **Cele:** (1) Claude sam zapisuje słaby punkt skilla w chwili, gdy go zauważy, bez przerywania zadania. (2) Raz dziennie,
  przy pierwszym otwarciu Monolith, uwagi stają się jednym zadaniem ogólnym w Zadaniach (Kokpit je już pokazuje). (3) Użytkownik
  przegląda je razem z Claude i poprawia skille.
- **Nie-cele:** automatyczna edycja skilli (zawsze wspólny przegląd); ocena skilli z logów sesji przez model; chmurowa rutyna
  (chmura nie widzi lokalnych plików, a komputer nie jest zawsze włączony); nowe miejsce w Kokpicie.
- **Anty-cele:** zepsuty skill, który narobi szkód przy teście; zasypanie użytkownika drobiazgami bez sposobu
  przycinania; zapis do prawdziwego vaulta w testach (Kodeks ZAPIS-1).

## Decyzje użytkownika

1. Łapać szeroko: lepiej zgłosić za dużo i z czasem przyciąć listę, niż coś pominąć.
2. Wyzwalacz: pierwsze otwarcie Monolith danego dnia (nie stała godzina, komputer bywa wyłączony).
3. Wynik: zadanie ogólne (`Tasks/tasks.md`), nie per projekt. Jeśli wczorajsze zadanie „Szlify skilli” jest otwarte,
   nowe punkty dopisujemy do jego checklisty; jeśli zrobione albo go nie ma, powstaje nowe.
4. Dowód działania: test z celowo zepsutym skillem oraz miernik po dwóch tygodniach (patrz niżej). Test ostrożny.

## Co Claude uznaje za słaby punkt (zgłasza zawsze, wszystkie cztery)

- musiałem obejść krok skilla, bo był nieaktualny lub błędny;
- użytkownik mnie poprawił, a powodem była luka w skillu;
- skill nie pokrył sytuacji, w której się znalazłem;
- skill kłócił się z `CLAUDE.md` projektu.

## Etapy (każdy ma własny plan i wdrożenie)

### Etap 1: zbieranie (bez kodu aplikacji)

- Reguła w globalnym `~/.claude/CLAUDE.md` (sekcja „Uwagi do skilli…”) rozszerzona: Claude **sam** zapisuje słaby punkt, nie
  tylko na zgłoszenie użytkownika. Jedna linia do `NEXUS/Vault/Arsenal/Skills/<slug>/uwagi.md` (pełna ścieżka od `~/projects/Brain_7224/`, jak w regule globalnej): co, kiedy,
  zawsze/nigdy, powód oraz data (`RRRR-MM-DD`) i znacznik nowej uwagi, który odróżnia ją od już zgłoszonych. Zadania nie przerywa.
- `skill-refinement` (krok „skasuj plik”) ma kasować tylko uwagi, które wchłonął, nie cały plik: inaczej znika to, co
  jeszcze nie zostało zgłoszone do zadania. Zmiana tego skilla idzie skillem `skill-creator`, za zgodą użytkownika.
- Format linii i znacznika ustala plan etapu 1 (decyzja wykonawcy; musi być parsowalny, bo czyta go etap 2).
- Zmiana reguł globalnych to zmiana konfiguracji: wymaga osobnej zgody użytkownika po przeczytaniu pełnego brzmienia.

### Etap 2: zadanie dzienne w Monolith

- **Konteksty i kierunek wołań** (`bc_cockpit` woła `services` kontekstów `bc_arsenal` i `bc_tasks`; `bc_arsenal` nie woła
  `bc_tasks`, cyklu nie ma):
  - `bc_arsenal`: właściciel `Arsenal/Skills`; odczyt `uwagi.md` i znacznik „zgłoszone” idą do istniejącego
    `repositories/skills.ts` (nie do nowego pliku: test architektury ogranicza, kto dotyka vaulta); `services` wystawia
    „nowe uwagi” i „oznacz jako zgłoszone”. Uwagi czytamy z każdego folderu skilla, który ma `uwagi.md`, także bez `skill.md`.
  - `bc_tasks`: nowe funkcje „znajdź otwarte zadanie po stałym tytule” (jawne sortowanie: `created`, przy remisie lub braku
    `id`) i „dopisz punkty do checklisty w `desc`” w `repositories` (tam wolno `lib/nexus/task-line.ts`; `services` go nie
    woła, reguła 5), wystawione przez `services`. Dopisanie pomija punkt, którego identyczny tekst już jest w `desc`.
  - `bc_cockpit`: `services` składa całość (nowe uwagi → dopisz albo utwórz → oznacz jako zgłoszone), `router.ts` +
    `schemas.ts` (trasa POST, plik `app/api/cockpit/.../route.ts` tylko re-eksportuje handler), `models.ts`.
  - **Kolejność zapisu:** najpierw zadanie (dopisz/utwórz), potem znacznik „zgłoszone”. Błąd po pierwszym kroku daje
    ponowną próbę następnego dnia, a dedup po tekście punktu nie dubluje. Błąd pierwszego kroku nie ustawia znacznika.
  - Zmian w teście architektury w tym samym commicie nie robimy; nazwy DTO ustala plan.
- **Wyzwalacz (moja decyzja):** pierwsze otwarcie aplikacji danego dnia, nie widok Kokpit: wołanie z klienta przy
  montowaniu powłoki aplikacji (`src/App.tsx`; `app/layout.tsx` to komponent serwerowy), do trasy POST. Dwie karty naraz:
  blokada po stronie serwera (w procesie). Osobnej „daty ostatniego uruchomienia” nie przechowujemy: idempotencję daje
  znacznik „zgłoszone” przy każdej uwadze oraz dedup po tekście, więc każde dodatkowe wywołanie nic nie robi.
  Zawodzi bezpiecznie: błąd nie blokuje aplikacji.
- **Zapis do vaulta:** tylko do `Tasks/tasks.md` przez istniejący serwis zadań (nie ręcznie w pliku: `desc` ma ucieczki
  znaków) oraz zmiana znacznika „zgłoszone” w `uwagi.md`. Zadanie: tytuł „Szlify skilli”, checklista w `desc`
  (`- [ ] <skill>: <uwaga>`), `project` puste (zadanie ogólne).
- **Reguła dopisz/utwórz (moja decyzja):** kluczem jest stały tytuł „Szlify skilli”. Otwarte = status `todo` lub
  `in_progress` (`deferred` i `to_review` Kokpit pomija, więc punkty zginęłyby z oczu). Jest otwarte zadanie (jedno, najstarsze;
  także z dzisiaj): dostaje nowe punkty. Brak otwartego (zrobione albo nie istnieje): nowe z `due` = dziś i `status: todo`.
  Brak nowych uwag: nic się nie dzieje (żadnych pustych zadań).
- **Dokumentacja:** etap 2 dopisuje do `docs/nexus-vault-formaty-yaml.md` format linii w `uwagi.md` i znacznik.
- Bez modelu (tylko odczyt plików i zapis): sekcja 6 Kodeksu (BEZP) nie dotyczy.
- Aplikacja zapisuje tylko do `Vault/`; kod skilli i `~/.claude` nie są zapisywane przez aplikację.

### Etap 3: test i miernik (ostrożny)

- **Test:** na jednorazowej kopii vaulta (`setupTempVault()`), z **kopią** skilla w katalogu tymczasowym z celowo
  nieaktualnym krokiem. Prawdziwe skille w `Arsenal/Skills` i symlinki w `~/.claude/skills/` nie są ruszane, a zepsuta kopia
  nie jest podpinana do żadnej sesji roboczej. Zbadać dwie rzeczy: (a) test jednostkowy etapu 2 (uwagi → zadanie, dopisz/utwórz,
  idempotencja); (b) ręczny sprawdzian etapu 1: czy Claude zapisuje uwagę, gdy skill jest zepsuty.
  **Wyjątek od ZAPIS-1, wybrany przez użytkownika (2026-12-05, opcja 2):** (b) wolno wykonać z prawdziwym vaultem, ale
  tylko z jednym testowym skillem o slugu `zz-test-uwagi` (zepsuta kopia, nigdzie niepodpięta; w sesji testowej wskazana w prompcie ścieżką do jej `skill.md`, bo symlinków w `~/.claude/skills/`
  nie dodajemy). Potwierdzenie użytkownika przy samym wdrożeniu testu jest nadal wymagane.
  Jedyny zapis do prawdziwego vaulta to `Arsenal/Skills/zz-test-uwagi/` (w tym jego `uwagi.md`); po teście usuwamy cały
  ten folder i potwierdzamy `git status` w NEXUS (czysto). Zgoda dotyczy tylko tego testu, nie innych zapisów próbnych.
- **Miernik:** po dwóch tygodniach: liczba zgłoszonych punktów, ile zamieniło się w poprawkę skilla, ile odrzucono jako
  drobiazg. Wynik służy do przycinania listy czterech sytuacji. Miernik czyta z `Tasks/tasks.md` (punkty checklisty w zadaniach „Szlify skilli”: `[x]` poprawione, komentarz
  `> odrzucone` pod punktem = drobiazg; `[!]` to FAIL z cyklu klikania w UI i nie znaczy „odrzucone”) i z historii skilli w git, **nie** z `uwagi.md`, bo `skill-refinement` kasuje ten plik po
  wchłonięciu uwag. Zgodność z `skill-refinement` (krok „skasuj plik”) sprawdza plan etapu 1.

## Co zostaje wykonawcy

Format linii i znacznika w `uwagi.md`, dokładne nazwy DTO i tras. Moje wybory (do sprawdzenia): rozszerzenie
istniejącego mechanizmu `uwagi.md` zamiast nowego pliku; zadanie ogólne o stałym tytule jako klucz „dopisz czy utwórz”.

## Etap 4 (osobny spec, tu tylko wymagania)

Zakładka „Rutyny” w Mapie, między „Skille” a „Ruch”: lista wszystkich automatyzacji i sprawdzeń cyklicznych Monolith
(przypomnienia cykliczne, audyty workspace, dzienne „Szlify skilli” itd.), z filtrami, dniami tygodnia i osią tygodnia.
**Wymaganie użytkownika:** jeśli rutyna zużywa tokeny, widać to na liście (tokeny na tydzień przy każdej rutynie, a przy
rutynach bez modelu wyraźne „bez modelu: 0”). Rutyna „Szlify skilli” z etapu 2 nie woła modelu, więc ma 0; sam zapis
uwag w sesji Claude zużywa tokeny sesji i nie jest jej kosztem.

## Otwarte (dla użytkownika po lekturze)

Brak: decyzje powyżej są jego. Zmiana reguły globalnej (etap 1) wymaga osobnej zgody przy wdrożeniu.
