# Kokpit: przypomnienia cykliczne

Data: 2026-12-03. Status: zatwierdzony przez użytkownika (rozmowa 2026-12-03).

## 1. Cel

Rzeczy, które wracają regularnie (na start: `/audyt-workspace` raz w miesiącu), odkładają się i umykają. Zadania się do tego nie nadają, bo przeszkadzają na liście. Kalendarz łatwo przeoczyć. Użytkownik zaczyna dzień od Kokpitu, więc przypomnienie ma być tam i ma się nie dać przeoczyć.

Sukces: w dniu terminu na górze Kokpitu jest pasek; „Zrobione” go chowa do następnego terminu.

## 2. Decyzje

| ID  | Temat         | Decyzja                                                                                                                                                                                                                                                                                                                            |
| --- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Miejsce       | Kokpit, żółty pasek na samej górze, nad „Moje aplikacje” (wybór użytkownika, makieta A).                                                                                                                                                                                                                                           |
| D2  | Kiedy widać   | Od dnia terminu (data lokalna) do kliknięcia „Zrobione”. Przed terminem nic. Bez „przypomnij później”.                                                                                                                                                                                                                             |
| D3  | Treść paska   | Ikona (§5), nazwa, „termin dziś” albo „termin minął N dni temu”, opcjonalna podpowiedź (np. `/audyt-workspace`), przycisk „Zrobione”.                                                                                                                                                                                              |
| D4  | Po „Zrobione” | Następny termin = dzień kliknięcia + odstęp (wybór użytkownika: od kliknięcia, nie od starego terminu). Pasek znika od razu.                                                                                                                                                                                                       |
| D5  | Dodawanie     | Użytkownik mówi agentowi „dodaj”, agent dopisuje wpis do pliku. W UI brak formularza dodawania i edycji.                                                                                                                                                                                                                           |
| D6  | Kilka naraz   | Kilka pasków jeden pod drugim, najstarszy termin na górze (moja decyzja).                                                                                                                                                                                                                                                          |
| D7  | Start         | Jeden wpis: audyt workspace, odstęp 1 miesiąc, pierwszy termin `2027-01-03` (audyt zrobiony 2026-12-03).                                                                                                                                                                                                                           |
| D8  | Poza zakresem | Powiadomienia systemowe, przypomnienia przed terminem, edycja w UI, `focus.md` (dojdzie później przez „dodaj”).                                                                                                                                                                                                                    |
| D9  | Kalendarz     | Przypomnienie widać też w kalendarzu jako żółty wpis „systemowy” w dniu `next` (prośba użytkownika). Tylko do odczytu, nigdy nie zapisywany do `Calendar/*.yaml`, jak `task_deadline`. Pokazuję tylko najbliższy termin, nie przyszłe powtórzenia (moja decyzja). Zaległe przypomnienie stoi w dniu swojego `next`, w przeszłości. |

## 3. Dane w vaulcie

Plik `Vault/Reminders/reminders.yaml` (zwykły, prywatny; nie `Work/`):

```yaml
reminders:
  - id: audyt-workspace
    name: Audyt workspace
    every: 1m # liczba + d (dni) / w (tygodnie) / m (miesiące)
    next: 2027-01-03 # RRRR-MM-DD, następny termin
    hint: /audyt-workspace # opcjonalne
```

- Wpis z błędem (brak `id`/`name`, zły `every` lub `next`) jest pomijany, jak w `Apps/apps.yaml`.
- „Zrobione” zmienia tylko pole `next` tego wpisu (przez `updateList` z `lib/nexus/yaml-store.ts`). Nic innego w pliku się nie zmienia.
- Dodanie miesiąca: 31 stycznia + 1m = ostatni dzień lutego (bez przeskoku na marzec).
- Format pliku opisać w `docs/nexus-vault-formaty-yaml.md` (tam agent sprawdza, jak „dodać”).

## 4. Kod (ADR-021)

Nowy kontekst `contexts/bc_reminders/` (wzór: `bc_apps`):

- `models.ts`: `Reminder { id, name, every: { n, unit: "d" | "w" | "m" }, next: string, hint?: string }`.
- `repositories.ts`: odczyt listy z `Reminders/reminders.yaml`, zapis nowego `next` dla `id`.
- `services.ts`: `dueReminders(today)` (tylko `next <= today`, sortowane po `next`, z liczbą dni po terminie); `markDone(id, today)` (nowe `next` = `today + every`). Nieznane `id` → błąd 404.
- `schemas.ts`: `ReminderDto { id, name, hint?, next, daysOverdue }`, zod dla `id` w trasie.
- `router.ts`: `GET /api/reminders` (zaległe na dziś), `POST /api/reminders/[id]/done`.

Trasy: `app/api/reminders/route.ts`, `app/api/reminders/[id]/done/route.ts` (tylko re-eksport).

UI: `src/features/home/RemindersBar.tsx`, wstawiony w `HomeView.tsx` nad `AppsRow`. Teksty w `src/i18n` (PL i EN). Po „Zrobione” pasek znika lokalnie, bez przeładowania Kokpitu. Błąd zapisu: pasek zostaje, krótki komunikat.

Kalendarz (`contexts/bc_calendar`): nowy typ wpisu `"reminder"` obok `task_deadline` w `CalendarEntry` (`models.ts`, `schemas.ts`). `services.ts` dokleja przypomnienia z `bc_reminders/services` do listy wpisów miesiąca (wszystkie, nie tylko zaległe). UI: żółty styl `kal-ev--reminder` / `pill--reminder` w `calendarEventStyle.ts`, `CalendarMonthGrid.tsx`, `calendar.css`; wpis typu `reminder` nie otwiera formularza edycji i nie liczy się do statystyk tygodnia (jak `task_deadline` w `CalendarView.tsx`).

„Dziś” liczy serwer w dacie lokalnej (jak przypomnienie o wizycie).

## 5. Ikona

Ikona od użytkownika (styl lucide; brak jej w `lucide-react` 0.546, więc wstawiona jako SVG w komponencie):

```html
<svg
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <path d="M15 4H7" />
  <path d="m18 16 3 3-3 3" />
  <path d="M3 4v13a2 2 0 0 0 2 2h16" />
  <path d="M7 14h7" />
  <path d="M7 9h12" />
</svg>
```

Rozmiar w pasku 18 px.

## 6. Testy

- `services`: termin dziś, po terminie, przed terminem; dodawanie d/w/m, w tym 31 stycznia + 1m.
- `repositories` na `setupTempVault()`: „Zrobione” zmienia tylko `next`; porównanie treści pliku z literałem. Wpis z błędem pomijany.
- `RemindersBar`: pokazuje zaległe, „Zrobione” chowa pasek.
- `bc_calendar/services`: przypomnienie pojawia się w dniu `next` jako `reminder`; nie trafia do pliku kalendarza.

## 7. Po wdrożeniu

- Utworzyć `Vault/Reminders/reminders.yaml` z wpisem z D7.
- Dodać pasek do Design OS (`Vault/Design/entries/`, kategoria `icons`): zrzut paska z ikoną, kod SVG w treści wpisu, `source: repo:monolith:src/features/home/RemindersBar.tsx`.
