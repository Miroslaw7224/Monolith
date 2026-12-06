---
name: zamknij-zadanie
description: Use when the user asks to commit, push, open a PR or close a finished task in Monolith ("zamknij zadanie", "zrób commit", "wypchnij", "zrób PR", "commit i push"). Checks origin/main, runs /verify, stages only own files, commits, pushes, opens a PR with a proof line and waits for CI. Never merges. Not for implementing features and not for the NEXUS repo.
---

# Zamknij zadanie (Monolith)

Zasady są w Kodeksie (`../NEXUS/Vault/Knowledge/kodeks.md`) i `CLAUDE.md`; tu tylko kolejność kroków i numery reguł.
Zgoda zależy od prośby (AGENT-5): „zrób commit" = kroki 0–4; „wypchnij", „zrób PR", „zamknij zadanie" = kroki 0–8.
Merge, force-push i kasowanie gałęzi są zawsze poza zgodą. Commitów i pushy nie zlecam pomocnikom.

0. **Co zalega** (tylko odczyt, zawsze, także przy samym „zrób commit"). Po `git fetch origin`:
   `git status -sb` (niezacommitowane), `git log --branches --not --remotes --oneline` (niewypchnięte commity),
   `git branch --no-merged origin/main` (gałęzie z pracą poza main), `git branch --merged origin/main`
   (scalone, do skasowania), `git stash list`, `git worktree list`. Podaję to w kilku liniach, a przy każdej
   pozycji jedną propozycję: wypchnąć, zacommitować, skasować (tylko za zgodą użytkownika) albo zostawić.
   Cudzych commitów i gałęzi nie ruszam, tylko je pokazuję (ZAKRES-3).
1. **Stan.** `git status`, `git diff`. Tylko własne pliki, jeden zamiar, bez formatowania sąsiedniego kodu
   (ZAKRES-1, ZAKRES-3). Cudzych zmian nie ruszam; przy kolizji w tym samym pliku stop i pytam.
   Gdy diff miesza tematy, dzielę na osobne commity. Na `main` najpierw tworzę gałąź `<typ>/<krótki-opis>`
   (typ jak w commitach: `feat`, `fix`, `docs`, `test`, `chore`, `ci`).
2. **Czy już nie zrobione.** `git fetch origin main`, `git log origin/main`, `gh pr view` (dla bieżącej gałęzi).
   Raport w paru zdaniach z użytą komendą. Zmiana już na main albo PR scalony: stop (DOWODY-4, CLAUDE.md).
3. **Dowód.** `/verify` (domyślnie skrypt lokalny). Kod wyjścia 0 na obecnym stanie (DOWODY-1).
   Zmiana widoku: sprawdzona w uruchomionej aplikacji (DOWODY-6). Hook `husky` formatuje przy commicie:
   gdy zmienił pliki po `/verify`, powtarzam `/verify` przed pushem.
4. **Commit.** `git add <jawne pliki>`, nigdy `-A` ani `commit -a`; bez `--no-verify`.
   Osobne commity: test architektury (ZAKRES-4), przeniesienia i refaktor (ZAKRES-2).
   Lockfile tylko przy celowej zmianie zależności, pliki generowane narzędziem (ZAKRES-5).
   Nowy skrypt: `chmod +x` oraz `git update-index --chmod=+x`.
   Wiadomość: `typ(zakres): opis` po polsku, na końcu linia atrybucji z przypomnienia sesji (`Co-Authored-By`).
   Bez sekretów (AGENT-8).
5. **Push.** Zwykły `git push -u origin <gałąź>`. Bez `--force`.
6. **PR.** `gh pr create`. Opis: co i dlaczego, linia dowodu bez czasu (np. `tsc, vitest (N testów), lint: exit 0`),
   granice dowodu (`nie uruchomiono: …` z powodem) (DOWODY-2, DOWODY-3), przy kodzie z LLM checklista BEZP.
   Bez sekretów. Na końcu stopka z przypomnienia sesji.
7. **CI.** `scripts/ci-wait.sh [PR]` (nie `gh pr checks` ręcznie). `zielone`: dalej. `nieudane: <kroki>`: pokazuję
   przyczynę, poprawiam tylko ją i wracam do kroków 3–7; po 2–3 próbach stop i raport (AGENT-6).
   Kod 2 zaraz po `gh pr create` często znaczy tylko, że CI jeszcze nie ruszyło: odczekaj ok. 20 s
   (sprawdź `gh run list --branch <gałąź>`) i powtórz `ci-wait.sh`. Dopiero kod 2 po ponowieniu
   („brak PR albo brak testów CI") oznacza, że dowodem jest `/verify` z kroku 3, i mówię to wprost.
   PR zmieniający wyłącznie `*.md`, `docs/**` i `.claude/**` celowo nie uruchamia CI (`paths-ignore` w
   `.github/workflows/ci.yml`): wtedy nie czekam, od razu kod 2 i dowód z `/verify`.
8. **Koniec.** Podaję link do PR, linię dowodu i wynik CI, a potem: „merge: decyzja użytkownika".
   Sprawdzam, czy pomocnik nie czeka na zgodę (`scripts/helpers.sh status`, `hc read`).
