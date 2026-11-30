#!/usr/bin/env python3
"""Pomiar „pamięci” agentów: ile kosztuje znalezienie odpowiedzi w vaulcie zwykłą sesją Claude Code.

Każde pytanie z pytania.json idzie do świeżej sesji `claude -p` (Sonnet) uruchomionej w Monolith,
z narzędziami tylko do odczytu, bez podagentów i bez zapisu historii sesji. Poprawność ocenia człowiek
(albo agent) według pola `wzorzec`; skrypt mierzy tury, czas, tokeny i koszt.

Użycie:  python3 scripts/bench-pamieci/run.py [ID ...]     (bez ID: wszystkie pytania)
Wyniki:  $XDG_STATE_HOME/bench-pamieci/<data-godzina>/ (surowy strumień <ID>.jsonl na pytanie + summary.tsv;
         kolumna `narzedzia` to wywołania narzędzi w kolejności, np. „Read(_index.md) → Grep(email)”)

Jak czytać: miarą jest koszt ($), nie suma tokenów (kolejne tury czytają kontekst z cache po ~10% ceny).
Kiedy budować wyszukiwarkę po vaulcie: gdy pytania z grup P/W/M mają średnio > 6 tur albo > 20 s,
albo gdy pojawi się błędna odpowiedź z powodu „nie znalazł”. Wyniki i historia: README.md obok.
Pole `wzorzec` opisuje stan vaulta z dnia ułożenia pytań: po zmianach w vaulcie zaktualizuj je.
"""
import datetime
import json
import os
import pathlib
import subprocess
import sys
import time

HERE = pathlib.Path(__file__).resolve().parent
MONOLITH = HERE.parents[1]
SUFFIX = "\n\nOdpowiedz krótko (do 5 zdań) i podaj, z którego pliku to wiesz."
ALLOWED = "Read,Grep,Glob,Bash(ls:*),Bash(grep:*),Bash(head:*),Bash(wc:*)"
DENIED = "Edit,Write,NotebookEdit,Agent"



def short_call(block):
    """Jedno wywołanie narzędzia jako „Nazwa(argument)”: dla plików sama nazwa pliku, reszta przycięta."""
    inp = block.get("input") or {}
    arg = inp.get("file_path") or inp.get("pattern") or inp.get("command") or inp.get("path") or ""
    if inp.get("file_path"):
        arg = pathlib.Path(arg).name
    arg = " ".join(str(arg).split())
    return f"{block.get('name')}({arg[:60]})"


def parse_stream(stdout):
    """Zdarzenie `result` (te same pola co --output-format json) i lista wywołań narzędzi z wiadomości asystenta."""
    result, tools = None, []
    for line in stdout.splitlines():
        try:
            ev = json.loads(line)
        except json.JSONDecodeError:
            continue
        if ev.get("type") == "assistant":
            for block in (ev.get("message") or {}).get("content") or []:
                if block.get("type") == "tool_use":
                    tools.append(short_call(block))
        elif ev.get("type") == "result":
            result = ev
    return result, tools


state = pathlib.Path(os.environ.get("XDG_STATE_HOME") or pathlib.Path.home() / ".local/state")
out_dir = state / "bench-pamieci" / datetime.datetime.now().strftime("%Y-%m-%d_%H%M")
out_dir.mkdir(parents=True, exist_ok=True)

questions = json.loads((HERE / "pytania.json").read_text(encoding="utf-8"))
only = set(sys.argv[1:])
rows = []
for q in questions:
    if only and q["id"] not in only:
        continue
    prompt = q["pytanie"] + ("" if q["id"] == "Q0" else SUFFIX)
    cmd = [
        "claude", "-p", prompt, "--model", "sonnet", "--output-format", "stream-json", "--verbose",
        "--permission-mode", "default", "--no-session-persistence", "--max-turns", "25",
        "--allowedTools", ALLOWED, "--disallowedTools", DENIED,
    ]
    t0 = time.monotonic()
    proc = subprocess.run(cmd, cwd=MONOLITH, capture_output=True, text=True, timeout=600)
    wall = time.monotonic() - t0
    (out_dir / f"{q['id']}.jsonl").write_text(proc.stdout or proc.stderr, encoding="utf-8")
    data, tools = parse_stream(proc.stdout)
    if data is None:
        print(q["id"], "BŁĄD", proc.stderr[:300], flush=True)
        continue
    u = data.get("usage", {})
    tokens = sum(u.get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"))
    row = {
        "id": q["id"], "kat": q["kat"][0], "tury": data.get("num_turns") or 0, "czas_s": round(wall),
        "tokeny_wej": tokens, "koszt_usd": round(data.get("total_cost_usd", 0), 4),
        "narzedzia": " → ".join(tools), "odpowiedz": (data.get("result") or "").replace("\n", " ⏎ "),
    }
    rows.append(row)
    print(f"{row['id']}\t{row['tury']} tur\t{row['czas_s']} s\t{row['tokeny_wej']} tok\t${row['koszt_usd']}", flush=True)
    print(f"\t{row['narzedzia'] or '(bez narzędzi)'}", flush=True)

cols = ["id", "kat", "tury", "czas_s", "tokeny_wej", "koszt_usd", "narzedzia", "odpowiedz"]
(out_dir / "summary.tsv").write_text(
    "\n".join(["\t".join(cols)] + ["\t".join(str(r[c]) for c in cols) for r in rows]) + "\n", encoding="utf-8"
)
deep = [r for r in rows if r["kat"] in "PWM"]
if deep:
    n = len(deep)
    print(
        f"\nP/W/M ({n} pytań): średnio {sum(r['tury'] for r in deep) / n:.1f} tur, "
        f"{sum(r['czas_s'] for r in deep) / n:.1f} s, ${sum(r['koszt_usd'] for r in deep) / n:.3f}"
    )
print(f"razem: ${sum(r['koszt_usd'] for r in rows):.2f}; wyniki: {out_dir}")
