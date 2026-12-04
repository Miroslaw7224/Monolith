# Plan: głęboki audyt skilla z `skill-creator-plus` bez dublowania skilli

Źródło: `C:\Users\miro7\Downloads\skill-creator-plus-main` (MIT, cudze; w WSL `/mnt/c/Users/miro7/Downloads/skill-creator-plus-main/skill-creator-plus-main`).
Spec nie jest potrzebny: zmiana to dopisek do trzech istniejących skilli plus dwa pliki pomocnicze. Nie dotyka kodu aplikacji ani `contexts/bc_*`.

## Cel i podział (jeden właściciel na zadanie)

| Zadanie                                     | Właściciel                   | Zmiana                                    |
| ------------------------------------------- | ---------------------------- | ----------------------------------------- |
| Głęboki audyt jednego skilla lub biblioteki | `audyt-workspace` (obszar 4) | nowa podsekcja + 2 pliki z plusa          |
| Poprawa skilla po uwagach                   | `skill-refinement`           | 1 linia: puść walidator przed zamknięciem |
| Nowy skill i jego testy                     | `writing-skills`             | 1 linia w checkliście: puść walidator     |
| Testy z benchmarkiem, strojenie opisu       | `skill-creator` (Anthropic)  | bez zmian                                 |

Plus **nie** staje się osobnym skillem. Nie ma więc nowego polecenia ani wyzwalacza, który konkurowałby z tymi czterema.
Tryby NEW i REFINE z plusa pomijamy, bo robią to `writing-skills` i `skill-refinement`.

## Kroki

1. **Przeczytać cały `validate_skill.py` (1326 linii) i `init_skill.py`.** Cudzy kod; szukamy sieci, zapisu poza folderem skilla,
   `subprocess`, `eval`. Wstępny grep niczego takiego nie pokazał, ale pełny odczyt jest warunkiem dalszych kroków.
   Gdy coś niepokojącego: stop, pytanie do użytkownika.
2. **Sprawdzić, czy to nie dubel.** `git log` NEXUS i `Vault/Arsenal/Skills/_przeglad.md`: czy ktoś nie dodał już walidatora skilli
   (`tools/skills_przeglad.py` liczy linie i spisy treści; nie ma przeglądu reguł). Sprawdzić też, skąd bierze się katalog
   `~/.claude/skills/audyt-workspace/scripts/` (w Arsenale tego folderu nie ma; `ls` zgłosił brak), żeby wiedzieć, gdzie położyć walidator.
3. **Skopiować pliki** (z `LICENSE` plusa jako nagłówek lub plik obok, bo MIT wymaga noty):
   - `references/audit-checklist.md` → `Vault/Arsenal/Skills/audyt-workspace/templates/audyt-skilla-reguly.md`;
   - `scripts/validate_skill.py` → obok `sprawdz_workspace.py` (miejsce z kroku 2).
     Pominąć: `README.md`, `assets/`, `examples/`, `init_skill.py`, `authoring-guide.md`, `testing.md` (nakładają się na `writing-skills`).
     Raz uruchomić walidator na kopii jednego skilla (`python3 -I ... <kopia>`), żeby zobaczyć, co łapie i ile hałasu daje.
4. **Zmiana w `audyt-workspace/skill.md`, obszar 4 (Skille).** Dopisać krótko, bez nowej sekcji głównej:
   „Gdy użytkownik prosi o głęboki audyt wskazanego skilla: uruchom `validate_skill.py <folder>`, przeczytaj skill w całości,
   oceń reguły z `templates/audyt-skilla-reguly.md` jako pass/fail/N/A z `plik:linia`. Raport i zgoda jak w sekcjach 4–5."
   Dopisać też regułę rozstrzygającą kolizje: wynik walidatora to kandydaci, nie wyroki; przy sprzeczności z `CLAUDE.md`
   projektu wygrywa `CLAUDE.md` (spójne z regułą z `~/.claude/CLAUDE.md`).
   Do raportu dla każdego skilla dopisać też: czy ma sędziego, czyli sprawdzian do uruchomienia (test, walidator, pomiar).
   Opinia pomocnika sędzią nie jest (zob. wpis KB `ambicja-ai-trzy-typy`).
   Skille zewnętrzne (`origin: external`) dalej pomijane, jak w sekcji 4.
5. **Jedna linia w `skill-refinement/skill.md`** (krok 5 „Przytnij”, na końcu): „Na koniec puść `validate_skill.py` na skillu; nowy błąd lub ostrzeżenie wraca do kroku 3.”
6. **Jedna linia w `writing-skills/skill.md`** (checklista „Skill Creation Checklist”): „Walidator `validate_skill.py` bez błędów.”
7. **Zmiany skilli robię skillem `skill-creator` (Anthropic), krótko, z uzasadnieniem zamiast wielkich liter** (reguła z `CLAUDE.md`).
   Edytować pliki w Arsenale (`skill.md`), nie przez symlink. Jeśli któryś z trzech ma `deployed` w projektach, odświeżyć
   `scripts/deploy-skill.sh <slug> <local_path> --force` po porównaniu kopii z Arsenałem.
8. **Weryfikacja.** `python3 -I ~/.claude/skills/audyt-workspace/scripts/sprawdz_workspace.py` i
   `python3 ~/projects/Brain_7224/NEXUS/tools/skills_przeglad.py`: audyt-workspace nie urósł ponad 500 linii (dziś 97), opisy bez zmian.
   Test na sucho: poprosić o „głęboki audyt skilla `minimalny-kod`” i sprawdzić, że odpala się `audyt-workspace`, a nie nowy skill.
9. **Commit.** NEXUS: commit i push od razu (pamięć `nexus-push-automatycznie`). Monolith: tylko ten plan, na gałęzi, bez pusha bez prośby.

## Czego nie robimy

- Nie instalujemy plusa jako skilla i nie dodajemy symlinku w `~/.claude/skills/`.
- Nie ruszamy `skill-creator` z `synced/` (synchronizacja go nadpisze).
- Nie zmieniamy opisów (`description`) trzech skilli, więc wyzwalacze zostają takie same.
- Nie dotykamy Kodeksu ani testu architektury.

## Ryzyka

- Walidator (1326 linii, cudzy) może dawać hałas na polskich skillach z polami Arsenału (`slug`, `summary`, `origin`...).
  Reguła FM4 plusa uzna je za „nieznane pola”. Krok 3 pokaże skalę; te ostrzeżenia mają być w raporcie jako „znane, Arsenał”, nie jako poprawki.
- Lista reguł jest po angielsku; raport audytu piszemy po polsku, reguły cytujemy po ID (np. `ST1`).
- Pliki z Downloads (Windows) trzeba skopiować, nie linkować; ścieżka `/mnt/c/` nie jest trwała.

## Zgoda

Zmiana skilli wymaga wyraźnej zgody użytkownika po przeczytaniu pełnego brzmienia (Kodeks, `CLAUDE.md`). Przed krokiem 4 pokażę dokładny tekst dopisków.
