# Zasady pracy agenta: ekonomia tokenów i pisanie planów

Pełne zasady ekonomii tokenów, wyboru modelu i `/effort` oraz pisania planów. `CLAUDE.md` zawiera tylko odsyłacz i zakaz zmieniania modelu bez użytkownika. Przy sprzeczności obowiązuje ten plik.

## Ekonomia tokenów (zasada nadrzędna przy delegowaniu)

Deleguj to, co zalałoby mój kontekst dużą ilością tekstu, a wraca jako krótki wniosek:

- **Wyszukiwanie i czytanie wielu plików** tylko po to, by coś znaleźć („gdzie jest X", „co używa Y",
  „jak działa moduł Z w skrócie") → `agy`. Sam czytam tylko pliki, które zaraz zmieniam.
- **Testy, lint, typecheck, build** (`npx vitest`, `npx tsc`, `npm run lint`, `npm run build`) → `cursor`
  z prośbą: „przeszło" z kodem wyjścia każdego polecenia albo kody wyjścia i lista `plik:linia + przyczyna`. Pełny output czytam tylko, gdy podsumowanie nie wystarcza.
- **Długie logi i stack trace'y** → pomocnik streszcza przyczynę.
- **Review diffa** → pomocnik zamiast moich podagentów (podagenci zużywają tokeny Claude).
- **Mechaniczne edycje w wielu plikach** → `cursor --role task`; potem sprawdzam `git diff --stat` i testy.

Nie deleguj drobnych pytań, które sprawdzę jednym `grep`/`Read`: prompt + odpowiedź kosztują więcej.

Claude Code: domyślnie Sonnet 5.5, Opus 5.5 tylko do architektury, trudnych bugów i dużych zmian bez jasnego planu.
Modelu Claude Code nie zmieniam sam: gdy zadanie wymaga Opusa (albo wystarczy Sonnet, a działa Opus),
mówię o tym użytkownikowi, a on przełącza `/model`. To samo dla poziomu wysiłku (`/effort`): domyślnie medium;
gdy zadanie wymaga high (np. destylacja chaotycznego źródła, scalanie lub audyt wielu wpisów) albo wystarczy low,
mówię o tym na początku zadania, a on przełącza `/effort`.

Przed pisaniem kodu (implementacja kroku planu, poprawka po znalezieniu przyczyny) przejdź skill `minimalny-kod`: najpierw użyj istniejącego kodu lub usuń, dopiero potem dopisuj.

## Pisanie planów (zakaz budowania kodu „na próbę")

Plan (`docs/superpowers/plans/`) piszę z samego rozumowania i odczytu istniejącego kodu. **Nie buduję kodu
ani środowiska testowego (scratch projekt, instalacja pakietów, uruchamianie testów) po to, by plan napisać**:
to spalanie tokenów, a implementacja i tak powstanie w kroku wykonania, w TDD.

- W planie: ścieżki plików, interfejsy (sygnatury), reguły działania, konkretne przypadki testowe z oczekiwanymi
  wartościami i komendy. Pełny kod tylko dla małych, współdzielonych formatów (np. `lib/nexus/`), i to napisany
  bez uruchamiania.
- Wolno sprawdzić fakty potrzebne do planu jednym `grep`/`Read` (typy rekordów, format zrzutu, wersje pakietów).
  Nie wolno prototypować całych modułów ani fuzzować ich „dla pewności".
- Weryfikacja kodu należy do wykonawcy planu (czerwony test, zielony test), nie do autora planu.
