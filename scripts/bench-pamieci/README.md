# Pomiar pamięci agentów (bench-pamieci)

Ile kosztuje zwykła sesja Claude Code (Sonnet, tylko odczyt), zanim odpowie na prawdziwe pytanie o vault.
Służy do decyzji, czy budować wyszukiwarkę po vaulcie (pomysł „brain.js”, RAG). Szczegóły i progi: docstring `run.py`.

```bash
python3 scripts/bench-pamieci/run.py          # wszystkie pytania z pytania.json
python3 scripts/bench-pamieci/run.py Q7 Q8    # wybrane
```

W `summary.tsv` kolumna `narzedzia` pokazuje wywołania narzędzi w kolejności (np. `Read(_index.md) → Grep(…)`);
pełny strumień zdarzeń sesji jest w `<ID>.jsonl`.

Grupy pytań: **I** fakt w zawsze ładowanym `CLAUDE.md`/`MEMORY.md`, **P** fakt w środku jednego pliku,
**W** baza wiedzy „po znaczeniu”, **M** wiele plików. Poprawność oceniaj według pola `wzorzec` i aktualizuj je,
gdy vault się zmieni. Każde uruchomienie zużywa limit konta Claude (11 sesji ≈ $1 według cennika API).

## Historia wyników (n=1 na pytanie, Sonnet)

| Data       | Stan vaulta                                                                                      | P/W/M: średnio tury | czas   | koszt  | Poprawne                   |
| ---------- | ------------------------------------------------------------------------------------------------ | ------------------- | ------ | ------ | -------------------------- |
| 2026-11-30 | przed porządkami                                                                                 | 4,0                 | 9,5 s  | $0.115 | 9 + 1 częściowa (Q5)       |
| 2026-11-30 | po: jedno źródło danych projektu, `summary` w bazie wiedzy                                       | 4,5                 | 10,1 s | $0.117 | 7 + 1 częściowa (Q5) z 8   |
| 2026-11-30 | + w `Monolith/CLAUDE.md` wskazówka „baza wiedzy → najpierw `Knowledge/_index.md`” (tylko Q7, Q8) | 7,0 (Q7: 3, Q8: 11) | 14,0 s | $0.139 | 2 z 2                      |
| 2026-11-30 | jak wyżej; Q3–Q13, w tym nowe Q11–Q13 (baza wiedzy)                                              | 3,2                 | 7,6 s  | $0.118 | 10 + 1 częściowa (Q5) z 11 |

Wnioski z 2026-11-30: przy n=1 różnice mieszczą się w szumie (Q8: 8 → 6 tur, Q9: 4 → 8 tur). Agent szuka
w treści plików (`grep`), a nie w `Knowledge/_index.md`, bo routing „baza wiedzy → najpierw indeks” jest tylko
w `NEXUS/CLAUDE.md`, którego sesje Monolith nie ładują. Próg budowy wyszukiwarki (> 6 tur albo > 20 s dla P/W/M,
albo błędna odpowiedź z braku trafienia) nie został przekroczony.

Po dodaniu wskazówki (Q7, Q8): Q7 sam podaje, że odpowiedział z kolumny „Opis” w `_index.md` (3 tury). Q8 czyta
kilka wpisów i składa pełniejszą odpowiedź (6 plików, 11 tur, 20 s). Zapis wyniku nie zawiera listy użytych
narzędzi, więc nie wiadomo, czy Q8 zaczął od indeksu. Przy n=1 wynik nie przesądza o budowie wyszukiwarki.

Pomiar Q3–Q13 z zapisem narzędzi: indeks bazy wiedzy jest pierwszym krokiem w Q8 i Q11 (`Read(_index.md)`), w Q7 i Q12
agent zaczyna od grepa po całym vaulcie, który trafia m.in. w indeks. Q8 tym razem w 3 turach (wcześniej 11), więc
poprzedni wynik był rozrzutem, nie regułą. Najwięcej tur: Q12 (5, jedno polecenie `cd … &&` odrzucone przez białą listę).
Próg budowy wyszukiwarki nie jest przekroczony.
