# Projektowanie nowej funkcji (spec przed kodem)

Pełne zasady projektowania nowej funkcji. `CLAUDE.md` zawiera tylko odsyłacz. Przy sprzeczności obowiązuje ten plik.

Dotyczy skilli `brainstorming` i `writing-plans`; te reguły mają pierwszeństwo nad ich domyślnym przebiegiem.

- Z użytkownikiem rozmawiam i specy piszę po polsku (nazwy plików też): `docs/superpowers/specs/RRRR-MM-DD-<temat>-design.md`;
  plany w `docs/superpowers/plans/`. Makiety kart UI: `docs/mockups/karty/cards/` (zaglądam tam najpierw).
- Projekt, który coś zapisuje, mówi, co i gdzie trafia do vaulta; przy `Work/` lub `owner: work` potrzebna jest
  jawna decyzja o prywatności.
- Projekt wskazuje kontekst `bc_*`, pięć plików, których dotyka, oraz nowe DTO i trasy. Zmiany w teście architektury
  to osobny commit (zob. „Struktura kodu” w `CLAUDE.md`).
- Zbyt duża zmiana na jeden spec: dzielę na etapy („etap 1-1”, „etap 1-2”, po jednym kontekście lub karcie),
  każdy etap ma własny spec → plan → wdrożenie.
- Przy wyborze podejścia, gdy dwa są równie dobre lub biblioteka jest niepewna, wolno poprosić pomocnika o drugą
  opinię (`--role advice`); większy spec recenzuje pomocnik, nie podagent Claude.
