# Mapa: widok „Skille” (użycie i tokeny)

Data: 2026-12-05. Wzór wyglądu: zrzuty z karty „Skills” aplikacji Rubric Second Brain (od użytkownika, w rozmowie).

## Po co

Użytkownik chce widzieć, których skilli naprawdę używa i ile tokenów na nie schodzi, żeby wiedzieć, które
dopracować, a które usunąć. Dziś przycisk „Skille” na pasku Mapy otwiera boczny panel z grupami skilli
(`NotePanel`, `target.kind === "skills"`) i nie pokazuje użycia.

Sukces: po kliknięciu „Skille” widać koła i listę z prawdziwymi liczbami z logów; liczby zgadzają się z ręcznym
zliczeniem wywołań `Skill` w wybranych logach (test na zmyślonych logach w katalogu tymczasowym).

## Zakres

- Klik „Skille” w `KnowledgeMap` pokazuje nowy widok na cały obszar mapy, **zamiast** bocznego panelu skilli.
  Stary panel skilli (grupy skilli w `NotePanel`) znika; podgląd treści skilla zostaje (`PreviewModal`,
  `previewSkill`), otwierany kliknięciem w koło albo wiersz listy.
- Widok ma cztery części (układ jak na zrzutach):
  1. **Pasek podsumowania** na górze: „Ostatnie 7/30 dni”, suma tokenów skilli (szacunek), liczba wszystkich użyć.
  2. **Przełączniki po prawej na górze:** `7 dni | 30 dni` (domyślnie 30) i `Używane | Wszystkie N` (domyślnie Używane).
  3. **Przełącznik po lewej:** `Najczęściej używane | Tokeny tygodniowo | Tokeny w runie`.
  4. **Koła po lewej** (nazwa i liczba użyć w kole; im większa wartość wybranej miary, tym większe pole) i
     **lista po prawej** (malejąco po wybranej mierze, numer wiersza, nazwa, pasek).
     Nad paskiem po prawej: liczba użyć. Pod paskiem po lewej: „N użyć · X tok”. Lista mieści się w oknie aplikacji
     i ma własny suwak; to, co wychodzi poza okno, przewija się.
- Przełącznik lewy zmienia **wszystko naraz**: wielkość kół, kolejność listy i długość paska (decyzja użytkownika).
  Miary: liczba użyć w oknie; tokeny na tydzień (suma tokenów w oknie podzielona przez liczbę tygodni okna: 1 albo
  ok. 4,3); średnia tokenów na jedno użycie.
- „Wszystkie” dodaje skille z Arsenału bez użyć w oknie (miara 0, małe koła na końcu listy). „Używane” pokazuje
  tylko te z użyciem ≥ 1.

## Dane

- Źródło: logi sesji Claude Code w `~/.claude/projects/`, wszystkie projekty, **rekurencyjnie** (podagenci leżą w
  `<sesja>/subagents/agent-*.jsonl`). Tylko odczyt, bez symlinków, ścieżka musi leżeć w `homedir()/.claude/projects`
  (jak `lib/git/repo-path.ts`).
  Użycie skilla = rekord `assistant` z blokiem `tool_use` o nazwie `Skill`, nazwa skilla w `input.skill`,
  czas w `timestamp`. Rekordy `api-request-blob` (bez `timestamp`) pomijamy. Drugie źródło: skill wywołany ręcznie
  poleceniem `/nazwa` (wpis `user` z `<command-name>`); liczymy oba, bo to też „użycie” (moja decyzja). Nazwę z logu
  normalizujemy (małe litery, ucinamy wiodące `/`, tylko `[a-z0-9:._-]`, max 64 znaki); odrzucone wpisy liczymy w
  `warnings` odpowiedzi, nie na liście. Podagenty (`isSidechain: true`)
  liczymy tak samo jak główną rozmowę.
- **Tokeny jednego użycia (szacunek, decyzja użytkownika):** `usage` powtarza się w wielu liniach tej samej wiadomości
  (sprawdzone w logu: 84 z 118 `message.id` ma duplikaty), więc **deduplikujemy po `message.id`** (ostatni wpis), a użycia po `tool_use.id`, ze wspólnym zbiorem dla wszystkich
  plików (wznowione i rozwidlone sesje kopiują historię do nowego pliku). Suma `input_tokens + cache_creation_input_tokens +
output_tokens` z rekordów `assistant` od wywołania skilla do następnej wiadomości użytkownika (wpisu `user`, który
  nie jest wynikiem narzędzia, nie ma `isMeta`, nie jest streszczeniem kompaktowania (`isCompactSummary`) ani wstawką
  `<command-…>`; te wpisy nie kończą okna), następnego wywołania `Skill` albo końca pliku. Dwa skille w jednej
  turze nie liczą tych samych tokenów dwa razy; przy kilku `tool_use Skill` w jednym rekordzie tokeny tego rekordu
  dzielimy po równo. Kompaktowanie kasuje starsze `tool_use` z logu: starsze użycia mogą być zaniżone (przyjmujemy,
  podpis „z logów”). `tokensPerRun` = 0, gdy `uses` = 0. `cache_read_input_tokens` pomijamy (ponowne czytanie tego samego
  kontekstu zawyżałoby liczby). W interfejsie podpis „szacunek”: w tym czasie model robi też inną pracę.
- Nazwa skilla z logu dopasowana do Arsenału po slugu. Skill spoza Arsenału (np. wtyczki `agentic-sdlc:…`) też
  trafia na listę pod nazwą z logu, bez podglądu treści.
- Prywatność: do aplikacji wychodzą tylko nazwa skilla, liczby i tokeny. Treści rozmów nie opuszczają parsera,
  nie trafiają do DTO ani do vaulta. Logi z projektów `owner: work` dają te same liczby (nazwa skilla nie jest
  daną klienta); **nic nie zapisujemy do Vaulta**.
- Wydajność: logi są duże (setki plików). Czytanie asynchroniczne, liniami; plik starszy niż okno (po `mtime`) pomijamy,
  ale wpisy w pozostałych plikach i tak filtrujemy po `timestamp`. Przed `JSON.parse` szybki test, czy linia ma `"Skill"`,
  `usage`, `command-name` albo jest wpisem `user` (granice okien). Cache w pamięci po `(ścieżka, mtimeMs, rozmiar)` + krótki TTL; przycisk odświeżenia pomija TTL.
  Błąd jednego pliku nie psuje odpowiedzi. Okno 7/30 dni to ostatnie 7×24 h / 30×24 h; dzielnik tygodni to 1 i 30/7.

## Gdzie w kodzie (ADR-021)

- Kontekst `bc_map` (skille na Mapie już tu są), pliki kontekstu (`services` to tu folder):
  - `schemas.ts`: zod zapytania (`days: 7|30`) i DTO `SkillUsageDto { name, slug|null (null = skill spoza Arsenału: bez podglądu, koło i wiersz nieklikalne), uses, tokens, tokensPerRun,
tokensPerWeek }` oraz podsumowanie `{ days, totalTokens, totalUses }`; mapery model → DTO.
  - `models.ts`: typ `SkillUsage` (wewnętrzny).
  - `services.ts` (albo `services/skillUsage.ts`, bo `services` to już folder): liczenie miar, scalanie z listą skilli
    z Arsenału (przez `services` kontekstu `bc_arsenal`, nie przez jego repozytorium), filtr okna.
  - `repositories.ts`: wywołanie czytnika logów, mapowanie rekord → model.
  - `router.ts` + `app/api/map/skills-usage/route.ts` (tylko re-eksport): `GET /api/map/skills-usage?days=7|30` (+ `refresh=1`); zod nazywa parametr `days`. Odpowiedź **zawsze zawiera też
    skille Arsenału z `uses: 0`**; przełącznik Używane/Wszystkie filtruje w UI.
- Odczyt logów to dostęp do plików poza vaultem, więc nowe miejsce `lib/claude-logs/` (tylko odczyt, jak `lib/git/`).
  Test architektury nie ma listy `fs` dla `lib/*` (sprawdzone), więc `lib/claude-logs/` przechodzi bez zmiany testu.
  Dopisujemy je do karty projektu (§ Architektura) w NEXUS; ewentualna zmiana testu = **osobny commit**.
- UI: `src/features/map/orb/SkillsUsageView.tsx` (+ style w `orb.css`), importuje z kontekstu tylko `schemas`.
  `KnowledgeMap.tsx`: przycisk „Skille” przełącza widok zamiast `setPanel({ kind: "skills" })`; usunąć tylko gałąź `kind: "skills"`
  w `NotePanel` (z kluczem `orbSkillsListAria` i jej testem). **Zostaje** `skillGroup` (heksy 3D, `SkillRing2d`).
  Widok skilli nie odmontowuje `<canvas>` sceny (`OrbScene` powstaje raz w `useEffect`): scena zostaje, z pauzą renderu,
  a widok leży na niej. Przycisk „Skille” jest przełącznikiem; ponowny klik albo `Escape` (obsługa w `KnowledgeMap.tsx`) wraca do mapy.
  Wykonawca dodaje do `OrbScene` małe API pauzy (`setPaused`) i pilnuje warstw: widok łapie zdarzenia wskaźnika
  (klik nie trafia w `handlePick` na canvasie), a `SkillRing2d` nie leży nad widokiem. Tryb mock mapy dostaje
  własne dane zastępcze widoku (e2e nie woła prawdziwych logów). i18n: klucze PL i EN (test parytetu).

## Aneks: zmiany po oglądzie na żywo (2026-12-05)

Te punkty zastępują sprzeczne zapisy wyżej (nakładka, pauza, chip):

- „Skille” jest trzecim przyciskiem grupy `3D Orb | 2D Map | Skille`, nie chipem.
- Skille to **trzeci tryb sceny** (jak 3D ↔ 2D), bez własnego tła i bez `setPaused`: `OrbScene.setSkillsMode`
  i uniform `uSkills` w `scene/points.ts` zapadają kropki do środka, koła wyrastają ze środka, lista wjeżdża z prawej;
  wyjście odwraca to samo.
- Największe koło ma 0,5 rozmiaru z układu `d3.pack` (`CIRCLE_SCALE` w `skillsUsageView.ts`); skaluje się tylko promienie.
- Koła mają gradient, poświatę, połysk i falowanie (wyłączone przy `prefers-reduced-motion`); napisy 7–11 px, skracane „…”.
- Wyszukiwarka nad widokiem powstała po przeglądzie (zmiana względem non-goals).

## Nie robimy (non-goals)

- Kosztu w dolarach, wyszukiwarki w widoku, zapisu czegokolwiek do vaulta, wywołań modelu (nie dotyczy BEZP).
- Pomiaru tokenów dokładnego co do skilla (log tego nie daje; szacunek jest świadomy).
- Przełącznika projektów; liczymy wszystkie projekty razem.

## Anty-cele

- Wolny widok (blokuje Mapę przy pierwszym wejściu): parsowanie ma być strumieniowe i poza głównym ładowaniem Mapy.
- Wyciek treści rozmów do DTO, odpowiedzi API lub testów.

## Zostawione wykonawcy (moje decyzje, do sprawdzenia)

- Wielkość kół: pole proporcjonalne do miary (promień ~ pierwiastek), pakowanie kół `d3-hierarchy` (`pack`, już w stosie).
- Kolor i styl: z istniejących tokenów motywu Mapy, akcent pomarańczowy jak na wzorze, jeśli pasuje do palety Mapy.
- Stan pusty (brak logów) i błąd odczytu: krótki komunikat zamiast koła.
- Czytnik logów przyjmuje katalog bazowy jako parametr (jak `lib/git`), żeby testy szły na katalogu tymczasowym.
  Stany puste: brak logów oraz „Używane” bez żadnego użycia (osobne komunikaty).
- Test: logi zmyślone w katalogu tymczasowym; zasada ZAPIS-1 nie dotyczy (nic nie zapisujemy), ale nie czytamy w testach
  prawdziwych `~/.claude`.
