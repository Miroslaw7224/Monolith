#!/usr/bin/env python3
"""Hook skilla segreguj-inbox (PreToolUse, Bash): każde POST /api/inbox/<id>/move pokazuje okno zgody.

Reguła skilla: bez zatwierdzenia użytkownika nie wołaj move. Przeniesienie zamyka wpis w Inboxie,
więc pomyłka jest trudna do cofnięcia. Hook działa od wywołania skilla do końca sesji (/clear).
"""
import json, re, sys

cmd = (json.load(sys.stdin).get("tool_input") or {}).get("command") or ""
if re.search(r"/api/inbox/[^/\s]+/move", cmd):
    target = re.search(r'"projectId"\s*:\s*"([^"]+)"', cmd) or re.search(r'"target"\s*:\s*"([^"]+)"', cmd)
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": "ask",
        "permissionDecisionReason": "segreguj-inbox: przeniesienie wpisu z Inboxu"
        + (f" (cel: {target.group(1)})" if target else "")
        + ". Zatwierdź tylko wiersz, który był w zaakceptowanej tabeli.",
    }}, ensure_ascii=False))
