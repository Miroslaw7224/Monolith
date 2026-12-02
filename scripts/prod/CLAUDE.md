# scripts/prod: ikona „Monolith”

Zmiana kodu trafia do ikony po merge'u do `main`: przy starcie robi się `git fetch origin main` i build. Gdy na 3101
działa serwer Monolith ze starszego builda, ikona sama go zatrzymuje (SIGTERM, tylko `next-server` z `Monolith-prod`),
buduje i startuje aktualną wersję; przy tym samym buildzie tylko otwiera okno.
Spec: `docs/superpowers/specs/2026-11-16-aplikacja-desktopowa-skrot-design.md`.

**Design OS** (port 3102) startuje razem z Monolith: `start-prod.sh` po starcie Monolith (także gdy Monolith już działa)
uruchamia `next start -p 3102 -H 127.0.0.1` z `~/projects/Brain_7224/DesignOS` (zmienna `DESIGN_OS_DIR`), bez worktree.
Wymaga zbudowanego `.next`: po zmianach w Design OS zrób tam `npm run build`. Brak katalogu lub builda tylko loguje
ostrzeżenie. Zajęty port 3102 = nie startuje drugiej kopii. Zamknięcie okna Monolith zatrzymuje też Design OS
(jedna pułapka `cleanup` w `start-prod.sh`). Spec: `docs/superpowers/specs/2026-12-02-kokpit-moje-aplikacje-design.md`.
