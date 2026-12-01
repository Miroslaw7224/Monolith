# scripts/prod: ikona „Monolith”

Zmiana kodu trafia do ikony po merge'u do `main`: przy starcie robi się `git fetch origin main` i build. Gdy na 3101
działa serwer Monolith ze starszego builda, ikona sama go zatrzymuje (SIGTERM, tylko `next-server` z `Monolith-prod`),
buduje i startuje aktualną wersję; przy tym samym buildzie tylko otwiera okno.
Spec: `docs/superpowers/specs/2026-11-16-aplikacja-desktopowa-skrot-design.md`.
