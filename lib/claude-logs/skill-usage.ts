import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";

/**
 * Odczyt logów sesji Claude Code (`~/.claude/projects/**\/*.jsonl`) do statystyk skilli. Tylko odczyt:
 * bez symlinków, bez wychodzenia poza katalog bazowy; na zewnątrz idą wyłącznie nazwa skilla, czas i liczby.
 */

export type SkillEvent = {
  /** `tool_use.id` albo `cmd:<uuid>` dla ręcznego `/polecenia`. */
  id: string;
  skill: string;
  /** Czas użycia w ms. */
  at: number;
  /** Szacunek: input + cache_creation + output (bez cache_read) w oknie od użycia do następnej wiadomości użytkownika. */
  tokens: number;
  source: "tool" | "command";
};

export type SkillLogResult = { events: SkillEvent[]; warnings: number };

const NAME_RE = /^[a-z0-9:._-]{1,64}$/;
const COMMAND_RE = /<command-name>\s*([^<\s]+)\s*<\/command-name>/;

/** Małe litery, bez wiodących `/`; `null`, gdy nazwa nie przejdzie `[a-z0-9:._-]{1,64}`. */
export function normalizeSkillName(raw: string): string | null {
  const name = raw.trim().replace(/^\/+/, "").toLowerCase();
  return NAME_RE.test(name) ? name : null;
}

type Op =
  | { t: "skill"; id: string; name: string; at: number; msg: string | null }
  | { t: "cmd"; id: string; name: string; at: number }
  | { t: "msg"; msg: string; tokens: number }
  | { t: "user" };

type FileResult = { events: SkillEvent[]; warnings: number };

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function usageTokens(u: unknown): number {
  if (typeof u !== "object" || u === null) return 0;
  const r = u as Record<string, unknown>;
  return num(r.input_tokens) + num(r.cache_creation_input_tokens) + num(r.output_tokens);
}

function userText(content: unknown): { text: string; toolResult: boolean } {
  if (typeof content === "string") return { text: content, toolResult: false };
  if (!Array.isArray(content)) return { text: "", toolResult: false };
  let toolResult = false;
  const parts: string[] = [];
  for (const b of content) {
    if (typeof b !== "object" || b === null) continue;
    const block = b as Record<string, unknown>;
    if (block.type === "tool_result") toolResult = true;
    else if (block.type === "text" && typeof block.text === "string") parts.push(block.text);
  }
  return { text: parts.join("\n"), toolResult };
}

/** Jedna linia logu → operacje; `warnings` rośnie przy odrzuconej nazwie skilla. */
function opsFromLine(line: string, warn: () => void): Op[] {
  let rec: Record<string, unknown>;
  try {
    rec = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return [];
  }
  const at = typeof rec.timestamp === "string" ? Date.parse(rec.timestamp) : NaN;
  if (Number.isNaN(at)) return [];
  const message = (rec.message ?? {}) as Record<string, unknown>;

  if (rec.type === "assistant") {
    const msg = typeof message.id === "string" ? message.id : null;
    const ops: Op[] = [];
    if (Array.isArray(message.content)) {
      for (const b of message.content) {
        const block = b as Record<string, unknown> | null;
        if (block?.type !== "tool_use" || block.name !== "Skill") continue;
        const input = (block.input ?? {}) as Record<string, unknown>;
        const name = typeof input.skill === "string" ? normalizeSkillName(input.skill) : null;
        if (name === null || typeof block.id !== "string") warn();
        else ops.push({ t: "skill", id: block.id, name, at, msg });
      }
    }
    if (msg !== null) ops.push({ t: "msg", msg, tokens: usageTokens(message.usage) });
    return ops;
  }

  if (rec.type === "user") {
    if (rec.isMeta === true || rec.isCompactSummary === true) return [];
    const { text, toolResult } = userText(message.content);
    if (toolResult) return [];
    const cmd = COMMAND_RE.exec(text);
    if (cmd) {
      const name = normalizeSkillName(cmd[1]);
      if (name === null) {
        warn();
        return [{ t: "user" }];
      }
      const uuid = typeof rec.uuid === "string" ? rec.uuid : String(at);
      return [{ t: "cmd", id: `cmd:${uuid}`, name, at }];
    }
    const head = text.trimStart();
    if (head.startsWith("<local-command") || head.startsWith("<command-")) return [];
    return [{ t: "user" }];
  }
  return [];
}

/** Tokeny wiadomości liczą się raz (na jej ostatniej linii) i trafiają do grupy skilli otwartej w tym miejscu. */
function foldOps(ops: Op[]): SkillEvent[] {
  const last = new Map<string, number>();
  ops.forEach((op, i) => {
    if (op.t === "msg") last.set(op.msg, i);
  });
  const events: SkillEvent[] = [];
  const seen = new Set<string>();
  let group: { msg: string | null; events: SkillEvent[] } | null = null;

  ops.forEach((op, i) => {
    if (op.t === "user") {
      group = null;
    } else if (op.t === "skill" || op.t === "cmd") {
      if (seen.has(op.id)) return;
      seen.add(op.id);
      const ev: SkillEvent = { id: op.id, skill: op.name, at: op.at, tokens: 0, source: op.t === "skill" ? "tool" : "command" };
      events.push(ev);
      if (op.t === "skill" && group !== null && group.msg !== null && group.msg === op.msg) group.events.push(ev);
      else group = { msg: op.t === "skill" ? op.msg : null, events: [ev] };
    } else if (group !== null && last.get(op.msg) === i) {
      for (const ev of group.events) ev.tokens += op.tokens / group.events.length;
    }
  });
  return events;
}

async function parseFile(file: string): Promise<FileResult> {
  const ops: Op[] = [];
  let warnings = 0;
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: "utf8" }), crlfDelay: Infinity });
  try {
    for await (const line of rl) {
      if (!(line.includes('"Skill"') || line.includes('"usage"') || line.includes("command-name") || line.includes('"user"'))) continue;
      ops.push(...opsFromLine(line, () => (warnings += 1)));
    }
  } catch {
    // plik nieczytelny w środku: liczymy to, co zdążyliśmy przeczytać
  }
  return { events: foldOps(ops).map((e) => ({ ...e, tokens: Math.round(e.tokens) })), warnings };
}

const cache = new Map<string, { mtimeMs: number; size: number; result: FileResult }>();

async function listLogFiles(dir: string, out: string[]): Promise<void> {
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (e.isSymbolicLink()) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await listLogFiles(full, out);
    else if (e.isFile() && e.name.endsWith(".jsonl")) out.push(full);
  }
}

/**
 * Użycia skilli od `sinceMs`. `root` tylko dla testów; domyślnie `~/.claude/projects`.
 * Użycia deduplikowane po `id` między plikami (wznowione sesje kopiują historię).
 */
export async function readSkillEvents(opts: { sinceMs: number; root?: string }): Promise<SkillLogResult> {
  let root: string;
  try {
    root = await fs.promises.realpath(opts.root ?? path.join(os.homedir(), ".claude", "projects"));
  } catch {
    return { events: [], warnings: 0 };
  }
  const files: string[] = [];
  await listLogFiles(root, files);

  const byId = new Map<string, SkillEvent>();
  let warnings = 0;
  for (const file of files) {
    let st: fs.Stats;
    try {
      st = await fs.promises.stat(file);
    } catch {
      continue;
    }
    if (st.mtimeMs < opts.sinceMs) continue;
    let hit = cache.get(file);
    if (!hit || hit.mtimeMs !== st.mtimeMs || hit.size !== st.size) {
      hit = { mtimeMs: st.mtimeMs, size: st.size, result: await parseFile(file) };
      cache.set(file, hit);
    }
    warnings += hit.result.warnings;
    for (const ev of hit.result.events) {
      if (ev.at < opts.sinceMs) continue;
      const prev = byId.get(ev.id);
      if (!prev || ev.tokens > prev.tokens) byId.set(ev.id, ev);
    }
  }
  return { events: [...byId.values()].sort((a, b) => a.at - b.at), warnings };
}
