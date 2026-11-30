# Pomiar pamięci agentów (bench-pamieci)

Ile kosztuje zwykła sesja Claude Code (Sonnet, tylko odczyt), zanim odpowie na prawdziwe pytanie o vault.
Służy do decyzji, czy budować wyszukiwarkę po vaulcie (pomysł „brain.js”, RAG). Szczegóły i progi: docstring `run.py`.

```bash
python3 scripts/bench-pamieci/run.py          # wszystkie pytania z pytania.json
python3 scripts/bench-pamieci/run.py Q7 Q8    # wybrane
```

Grupy pytań: **I** fakt w zawsze ładowanym `CLAUDE.md`/`MEMORY.md`, **P** fakt w środku jednego pliku,
**W** baza wiedzy „po znaczeniu”, **M** wiele plików. Poprawność oceniaj według pola `wzorzec` i aktualizuj je,
gdy vault się zmieni. Każde uruchomienie zużywa limit konta Claude (11 sesji ≈ $1 według cennika API).

## Historia wyników (n=1 na pytanie, Sonnet)

| Data       | Stan vaulta                                                | P/W/M: średnio tury | czas   | koszt  | Poprawne                 |
| ---------- | ---------------------------------------------------------- | ------------------- | ------ | ------ | ------------------------ |
| 2026-11-30 | przed porządkami                                           | 4,0                 | 9,5 s  | $0.115 | 9 + 1 częściowa (Q5)     |
| 2026-11-30 | po: jedno źródło danych projektu, `summary` w bazie wiedzy | 4,5                 | 10,1 s | $0.117 | 7 + 1 częściowa (Q5) z 8 |

Wnioski z 2026-11-30: przy n=1 różnice mieszczą się w szumie (Q8: 8 → 6 tur, Q9: 4 → 8 tur). Agent szuka
w treści plików (`grep`), a nie w `Knowledge/_index.md`, bo routing „baza wiedzy → najpierw indeks” jest tylko
w `NEXUS/CLAUDE.md`, którego sesje Monolith nie ładują. Próg budowy wyszukiwarki (> 6 tur albo > 20 s dla P/W/M,
albo błędna odpowiedź z braku trafienia) nie został przekroczony.
