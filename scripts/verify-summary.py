#!/usr/bin/env python3
"""Podsumowanie weryfikacji: tsc + vitest + lint (+ build) w kilkunastu liniach, z kodami wyjścia.

Użycie: verify-summary.py [--build] [--limit N] [--tail N] [--timeout S] [ścieżki testów]
Zawsze uruchamia wszystkie komendy (wynik jednej nie zasłania pozostałych); pełne logi i surowe raporty JSON
trafiają do katalogu z mkdtemp (0700), a jego ścieżka jest w wyniku. Kod wyjścia: 0 tylko przy PRZESZŁO,
1 gdy coś nie przeszło, padło, przekroczyło czas lub nie dało się sparsować, 2 przy błędnych argumentach.
Spec: docs/superpowers/specs/2026-12-02-podsumowanie-weryfikacji-design.md
"""
import argparse
import json
import os
import re
import signal
import subprocess
import sys
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
# Ten sam wzorzec ścieżki testu co w approve-check.py (bez flag: nie zaczyna się od '-').
TOKEN = r"(?!-)[A-Za-z0-9_./\[\]@-]+"
LINT_PATHS = ["app", "lib", "src", "tests", "contexts", "proxy.ts"]
TSC_LINE = re.compile(r"^(?P<f>.+?)\((?P<l>\d+),(?P<c>\d+)\): error (?P<code>TS\d+): (?P<m>.*)$")
PARSE_FAIL = "PARSOWANIE NIE POWIODŁO SIĘ"


def positive_int(value: str) -> int:
    try:
        n = int(value)
    except ValueError:
        raise argparse.ArgumentTypeError(f"oczekiwano liczby całkowitej, jest: {value}")
    if n <= 0:
        raise argparse.ArgumentTypeError(f"oczekiwano liczby > 0, jest: {value}")
    return n


def parse_args(argv):
    p = argparse.ArgumentParser(prog="verify-summary.py", allow_abbrev=False)
    p.add_argument("--build", action="store_true")
    p.add_argument("--limit", type=positive_int, default=20)
    p.add_argument("--tail", type=positive_int, default=40)
    p.add_argument("--timeout", type=positive_int, default=600)
    p.add_argument("paths", nargs="*")
    return p.parse_args(argv)


def validate_paths(paths, repo: Path):
    for raw in paths:
        reason = None
        if (
            not re.fullmatch(TOKEN, raw)
            or ".." in raw.split("/")
            or raw.startswith(("/", "~"))
            or "\\" in raw
        ):
            reason = "niedozwolona ścieżka (tylko względna wewnątrz repo, bez .., ~, / na początku i \\)"
        else:
            try:
                resolved = (repo / raw).resolve()
                if not (resolved == repo or repo in resolved.parents):
                    reason = "ścieżka wychodzi poza repo"
                elif not resolved.exists():
                    reason = "ścieżka nie istnieje"
            except (OSError, RuntimeError):  # np. pętla symlinków
                reason = "nie da się rozwiązać ścieżki (np. pętla symlinków)"
        if reason:
            print(f"verify-summary.py: {reason}: {raw}", file=sys.stderr)
            sys.exit(2)


class Result:
    def __init__(self, label, argv, log: Path):
        self.label = label
        self.argv = argv
        self.log = log
        self.code = None
        self.timed_out = False

    def tail_lines(self, n):
        try:
            lines = self.log.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            return []
        return lines[1:][-n:]  # pierwsza linia logu to argv


def run_command(label, argv, logdir: Path, timeout: int) -> Result:
    res = Result(label, argv, logdir / f"{label}.log")
    with open(res.log, "w", encoding="utf-8") as log:
        log.write(" ".join(argv) + "\n")
        log.flush()
        proc = subprocess.Popen(
            argv,
            cwd=REPO,
            stdin=subprocess.DEVNULL,
            stdout=log,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        try:
            res.code = proc.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            res.timed_out = True
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            proc.wait()
    return res


def rel(path: str) -> str:
    try:
        return str(Path(path).resolve().relative_to(REPO))
    except (ValueError, OSError):
        return path


def first_line(text) -> str:
    lines = str(text).splitlines()
    return lines[0] if lines else ""


def parse_tsc(text: str, code: int):
    """Lista (loc, tekst) albo None, gdy nie da się sparsować (kod ≠ 0 bez ani jednego dopasowania)."""
    problems = []
    for line in text.splitlines():
        m = TSC_LINE.match(line)
        if m:
            problems.append((f"{m['f']}:{m['l']}", f"{m['code']} {m['m']}"))
    if code != 0 and not problems:
        return None
    return problems


def parse_vitest(json_path: Path):
    """(testów, nie przeszło, problemy) albo None."""
    try:
        d = json.loads(json_path.read_text(encoding="utf-8"))
        if not isinstance(d, dict):
            return None
        total, failed = int(d["numTotalTests"]), int(d["numFailedTests"])
        problems = []
        for suite in d["testResults"]:
            name = suite.get("name", "")
            loc_file = rel(name)
            asserts = suite.get("assertionResults", [])
            suite_msg = first_line(suite.get("message", ""))
            if suite.get("status") == "failed" and (suite_msg or not asserts):
                problems.append((loc_file, suite_msg or "suite nie wystartował"))
            for a in asserts:
                if a.get("status") != "failed":
                    continue
                msgs = a.get("failureMessages") or [""]
                line = re.search(re.escape(name) + r":(\d+):\d+", "\n".join(msgs))
                loc = f"{loc_file}:{line.group(1)}" if line else loc_file
                title = " > ".join(list(a.get("ancestorTitles", [])) + [a.get("title", "")])
                msg = first_line(msgs[0])
                problems.append((loc, f"{title}: {msg}" if msg else title))
        return total, failed, problems
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None


def parse_lint(json_path: Path):
    """(błędów, ostrzeżeń, problemy) albo None."""
    try:
        d = json.loads(json_path.read_text(encoding="utf-8"))
        if not isinstance(d, list):
            return None
        errors = sum(int(f["errorCount"]) for f in d)  # errorCount już zawiera błędy fatalne
        warnings = sum(int(f["warningCount"]) for f in d)
        problems = []
        for f in d:
            for m in f["messages"]:
                if m.get("severity") == 2:
                    rule = m.get("ruleId")
                    msg = first_line(m.get("message", ""))
                    problems.append((f"{rel(f['filePath'])}:{m.get('line', 0)}", f"{rule} {msg}" if rule else msg))
        return errors, warnings, problems
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None


def section(res: Result, fragment, problems, opts, parse_failed=False):
    head = f"{res.label:<24}" + ("exit: timeout" if res.timed_out else f"exit {res.code}")
    if parse_failed:
        fragment = PARSE_FAIL
    lines = [head + (f"   {fragment}" if fragment else "")]
    if parse_failed or res.timed_out or problems is None:
        lines += [f"  {l}" for l in res.tail_lines(opts.tail)]
    else:
        for loc, text in problems[: opts.limit]:
            lines.append(f"  {loc}  {text}")
        if len(problems) > opts.limit:
            lines.append(f"  i {len(problems) - opts.limit} więcej, zob. log")
    return lines


def main(argv=None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # -I ignoruje PYTHONUTF8; literały wyniku mają polskie znaki
    opts = parse_args(sys.argv[1:] if argv is None else argv)
    validate_paths(opts.paths, REPO)

    logdir = Path(tempfile.mkdtemp(prefix="verify-summary-"))
    os.chmod(logdir, 0o700)
    vjson, ljson = logdir / "vitest.json", logdir / "lint.json"
    out, failed = [], []

    tsc = run_command("tsc", ["npx", "tsc", "--noEmit", "--pretty", "false"], logdir, opts.timeout)
    text = tsc.log.read_text(encoding="utf-8", errors="replace") if tsc.log.exists() else ""
    problems = None if tsc.timed_out else parse_tsc(text, tsc.code)
    bad = tsc.timed_out or tsc.code != 0 or problems is None
    out += section(tsc, None if problems is None else f"błędów: {len(problems)}", problems, opts,
                   parse_failed=problems is None and not tsc.timed_out)
    if bad:
        failed.append("tsc")

    vargv = ["npx", "vitest", "run", "--reporter=json", f"--outputFile={vjson}", *opts.paths]
    vit = run_command("vitest", vargv, logdir, opts.timeout)
    parsed = None if vit.timed_out else parse_vitest(vjson)
    if parsed is None:
        out += section(vit, None, None, opts, parse_failed=not vit.timed_out)
        failed.append("vitest")
    else:
        total, nfail, problems = parsed
        frag = f"testów: {total}" + (f", nie przeszło: {nfail}" if nfail else "")
        out += section(vit, frag, problems, opts)
        if vit.code != 0 or nfail or total == 0:
            failed.append("vitest")

    largv = ["npx", "eslint", *LINT_PATHS, "-f", "json", "-o", str(ljson)]
    lint = run_command("lint", largv, logdir, opts.timeout)
    parsed = None if lint.timed_out else parse_lint(ljson)
    if parsed is None:
        out += section(lint, None, None, opts, parse_failed=not lint.timed_out)
        failed.append("lint")
    else:
        errors, warnings, problems = parsed
        out += section(lint, f"błędów: {errors}, ostrzeżeń: {warnings}", problems, opts)
        if lint.code != 0 or errors:
            failed.append("lint")

    if opts.build:
        build = run_command("build", ["npm", "run", "build"], logdir, opts.timeout)
        head = f"{'build':<24}" + ("exit: timeout" if build.timed_out else f"exit {build.code}")
        out.append(head)
        if build.timed_out or build.code != 0:
            out += [f"  {l}" for l in build.tail_lines(opts.tail)]
            failed.append("build")

    skipped = []
    if not opts.build:
        skipped.append("build (brak --build)")
    if opts.paths:
        skipped.append(f"pełny vitest (tylko {' '.join(opts.paths)})")
    if skipped:
        out.append("nie uruchomiono: " + "; ".join(skipped))
    out.append("PRZESZŁO" if not failed else "NIE PRZESZŁO: " + ", ".join(failed))
    logs = "tsc,vitest,lint,build" if opts.build else "tsc,vitest,lint"
    out.append(f"pełne logi i raporty: {logdir}/{{{logs}}}.log, vitest.json, lint.json")
    print("\n".join(out))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
