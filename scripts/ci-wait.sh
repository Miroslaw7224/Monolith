#!/usr/bin/env bash
# Czeka na koniec CI pull requesta bieżącej gałęzi i wypisuje jedną linię:
#   zielone                  (kod 0)
#   nieudane: <kroki>        (kod 1)
#   brak PR lub błąd gh      (kod 2, komunikat na stderr)
# Użycie: scripts/ci-wait.sh [numer-PR]
set -u

pr=("$@")

# --watch czeka do końca; --fail-fast kończy przy pierwszym błędzie. Tabelę wyrzucamy.
gh pr checks "${pr[@]}" --watch --fail-fast --interval 15 >/dev/null 2>&1

# gh 2.46 nie zna --json; tabela jest rozdzielona tabulatorami: nazwa, wynik, czas, adres.
table=$(gh pr checks "${pr[@]}" 2>&1)
if ! printf '%s' "$table" | grep -q "$(printf '\t')"; then
  echo "brak PR albo brak testów CI: $(printf '%s' "$table" | head -1)" >&2
  exit 2
fi

failed=$(printf '%s\n' "$table" | awk -F'\t' '$2 == "fail" || $2 == "cancel" {printf "%s%s", sep, $1; sep = ", "}')
if [ -n "$failed" ]; then
  echo "nieudane: $failed"
  exit 1
fi
echo "zielone"
