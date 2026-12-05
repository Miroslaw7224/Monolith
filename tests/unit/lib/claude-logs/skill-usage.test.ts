// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { normalizeSkillName, readSkillEvents } from "@/lib/claude-logs/skill-usage";

const NOW = Date.parse("2026-12-05T12:00:00Z");
const DAY = 86_400_000;
const SINCE = NOW - 30 * DAY;

let root = "";

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "claude-logs-")));
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

const iso = (daysAgo: number, sec = 0) => new Date(NOW - daysAgo * DAY + sec * 1000).toISOString();

type Usage = { input_tokens: number; cache_creation_input_tokens: number; output_tokens: number; cache_read_input_tokens?: number };
const usage = (i: number, c: number, o: number, r = 0): Usage => ({
  input_tokens: i,
  cache_creation_input_tokens: c,
  output_tokens: o,
  cache_read_input_tokens: r,
});

/** Linia `assistant` z jednym blokiem; `skills` to bloki tool_use Skill. */
function assistant(opts: { msg: string; at: string; use?: Usage; skill?: { id: string; name: string } }): string {
  const content = opts.skill
    ? [{ type: "tool_use", id: opts.skill.id, name: "Skill", input: { skill: opts.skill.name } }]
    : [{ type: "text", text: "ok" }];
  return JSON.stringify({
    type: "assistant",
    timestamp: opts.at,
    uuid: `u-${opts.msg}-${opts.skill?.id ?? "t"}`,
    message: { id: opts.msg, content, usage: opts.use ?? usage(0, 0, 0) },
  });
}

const userText = (at: string, text = "dalej", extra: Record<string, unknown> = {}) =>
  JSON.stringify({ type: "user", timestamp: at, uuid: `user-${at}`, message: { content: text }, ...extra });

const toolResult = (at: string) =>
  JSON.stringify({
    type: "user",
    timestamp: at,
    uuid: `tr-${at}`,
    message: { content: [{ type: "tool_result", tool_use_id: "x", content: "wynik" }] },
  });

function writeLog(rel: string, lines: string[]): string {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join("\n") + "\n");
  return file;
}

describe("normalizeSkillName", () => {
  it("zamienia na małe litery i ucina wiodący ukośnik", () => {
    expect(normalizeSkillName("/Segreguj-Inbox")).toBe("segreguj-inbox");
  });
  it("zostawia nazwę z dwukropkiem (skill wtyczki)", () => {
    expect(normalizeSkillName("agentic-sdlc:planning-from-spec")).toBe("agentic-sdlc:planning-from-spec");
  });
  it("odrzuca nazwę ze spacją", () => {
    expect(normalizeSkillName("zły skill")).toBeNull();
  });
  it("odrzuca nazwę dłuższą niż 64 znaki", () => {
    expect(normalizeSkillName("a".repeat(65))).toBeNull();
  });
});

describe("readSkillEvents", () => {
  it("liczy tylko wywołania Skill z okna", async () => {
    writeLog("p1/s1.jsonl", [
      assistant({ msg: "m1", at: iso(40), skill: { id: "t-old", name: "stary" } }),
      assistant({ msg: "m2", at: iso(2), skill: { id: "t-new", name: "nowy" } }),
    ]);
    const r = await readSkillEvents({ root, sinceMs: SINCE });
    expect(r.events.map((e) => e.skill)).toEqual(["nowy"]);
    expect(r.events[0]).toMatchObject({ id: "t-new", source: "tool" });
  });

  it("pomija rekordy bez timestamp (api-request-blob)", async () => {
    writeLog("p1/s1.jsonl", [
      JSON.stringify({ type: "api-request-blob", timestamp: null, message: { content: [{ type: "tool_use", id: "z", name: "Skill", input: { skill: "x" } }] } }),
    ]);
    expect((await readSkillEvents({ root, sinceMs: SINCE })).events).toEqual([]);
  });

  it("liczy tokeny jednej wiadomości raz, mimo powtórzonego usage w wielu liniach", async () => {
    writeLog("p1/s1.jsonl", [
      assistant({ msg: "m1", at: iso(1), use: usage(2, 100, 10), skill: { id: "t1", name: "plan" } }),
      assistant({ msg: "m1", at: iso(1, 1), use: usage(2, 100, 50) }),
      assistant({ msg: "m1", at: iso(1, 2), use: usage(2, 100, 50) }),
    ]);
    const [e] = (await readSkillEvents({ root, sinceMs: SINCE })).events;
    expect(e.tokens).toBe(2 + 100 + 50);
  });

  it("nie wlicza cache_read_input_tokens", async () => {
    writeLog("p1/s1.jsonl", [
      assistant({ msg: "m1", at: iso(1), use: usage(1, 2, 3, 99_999), skill: { id: "t1", name: "plan" } }),
    ]);
    expect((await readSkillEvents({ root, sinceMs: SINCE })).events[0].tokens).toBe(6);
  });

  it("zamyka okno na prawdziwej wiadomości użytkownika, ale nie na tool_result, isMeta, kompaktowaniu ani wstawce <command-", async () => {
    writeLog("p1/s1.jsonl", [
      assistant({ msg: "m1", at: iso(1), use: usage(0, 0, 10), skill: { id: "t1", name: "plan" } }),
      toolResult(iso(1, 1)),
      userText(iso(1, 2), "treść skilla", { isMeta: true }),
      userText(iso(1, 3), "streszczenie", { isCompactSummary: true }),
      userText(iso(1, 4), "<local-command-stdout>ok</local-command-stdout>"),
      assistant({ msg: "m2", at: iso(1, 5), use: usage(0, 0, 20) }),
      userText(iso(1, 6), "prawdziwa wiadomość"),
      assistant({ msg: "m3", at: iso(1, 7), use: usage(0, 0, 500) }),
    ]);
    expect((await readSkillEvents({ root, sinceMs: SINCE })).events[0].tokens).toBe(30);
  });

  it("zamyka okno na następnym Skill i nie liczy tych samych tokenów dwa razy", async () => {
    writeLog("p1/s1.jsonl", [
      assistant({ msg: "m1", at: iso(1), use: usage(0, 0, 10), skill: { id: "t1", name: "a" } }),
      assistant({ msg: "m2", at: iso(1, 1), use: usage(0, 0, 40), skill: { id: "t2", name: "b" } }),
    ]);
    const tokens = Object.fromEntries((await readSkillEvents({ root, sinceMs: SINCE })).events.map((e) => [e.skill, e.tokens]));
    expect(tokens).toEqual({ a: 10, b: 40 });
  });

  it("dzieli tokeny po równo, gdy jedna wiadomość wywołuje kilka Skill", async () => {
    writeLog("p1/s1.jsonl", [
      assistant({ msg: "m1", at: iso(1), use: usage(0, 0, 100), skill: { id: "t1", name: "a" } }),
      assistant({ msg: "m1", at: iso(1, 1), use: usage(0, 0, 100), skill: { id: "t2", name: "b" } }),
    ]);
    const events = (await readSkillEvents({ root, sinceMs: SINCE })).events;
    expect(events.map((e) => e.tokens)).toEqual([50, 50]);
  });

  it("liczy polecenie <command-name> jako użycie ze źródłem command", async () => {
    writeLog("p1/s1.jsonl", [
      userText(iso(1), "<command-name>/Segreguj-Inbox</command-name>\n<command-message>x</command-message>"),
      assistant({ msg: "m1", at: iso(1, 1), use: usage(0, 0, 70) }),
    ]);
    const [e] = (await readSkillEvents({ root, sinceMs: SINCE })).events;
    expect(e).toMatchObject({ skill: "segreguj-inbox", source: "command", tokens: 70 });
  });

  it("czyta rekurencyjnie logi podagentów", async () => {
    writeLog("p1/sesja/subagents/agent-1.jsonl", [
      assistant({ msg: "m1", at: iso(1), skill: { id: "t-sub", name: "plan" } }),
    ]);
    expect((await readSkillEvents({ root, sinceMs: SINCE })).events.map((e) => e.id)).toEqual(["t-sub"]);
  });

  it("liczy użycie raz, gdy ta sama historia jest w dwóch plikach", async () => {
    const line = assistant({ msg: "m1", at: iso(1), use: usage(0, 0, 10), skill: { id: "t1", name: "plan" } });
    writeLog("p1/s1.jsonl", [line]);
    writeLog("p1/s2.jsonl", [line]);
    expect((await readSkillEvents({ root, sinceMs: SINCE })).events).toHaveLength(1);
  });

  it("pomija uszkodzoną linię i liczy dalej", async () => {
    writeLog("p1/s1.jsonl", [
      '{"type":"assistant","Skill" nie-json',
      assistant({ msg: "m1", at: iso(1), skill: { id: "t1", name: "plan" } }),
    ]);
    expect((await readSkillEvents({ root, sinceMs: SINCE })).events).toHaveLength(1);
  });

  it("zlicza odrzuconą nazwę w warnings, a nie na liście", async () => {
    writeLog("p1/s1.jsonl", [assistant({ msg: "m1", at: iso(1), skill: { id: "t1", name: "zły skill" } })]);
    const r = await readSkillEvents({ root, sinceMs: SINCE });
    expect(r.events).toEqual([]);
    expect(r.warnings).toBe(1);
  });

  it("nie idzie za symlinkiem poza katalog logów", async () => {
    const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "claude-outside-")));
    try {
      fs.writeFileSync(path.join(outside, "x.jsonl"), assistant({ msg: "m1", at: iso(1), skill: { id: "t1", name: "plan" } }) + "\n");
      fs.mkdirSync(path.join(root, "p1"));
      fs.symlinkSync(path.join(outside, "x.jsonl"), path.join(root, "p1", "link.jsonl"));
      fs.symlinkSync(outside, path.join(root, "p2"));
      expect((await readSkillEvents({ root, sinceMs: SINCE })).events).toEqual([]);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  it("brak katalogu logów daje pusty wynik", async () => {
    expect(await readSkillEvents({ root: path.join(root, "nie-ma"), sinceMs: SINCE })).toEqual({ events: [], warnings: 0 });
  });

  it("pomija plik, którego mtime jest starszy niż okno", async () => {
    const file = writeLog("p1/s1.jsonl", [assistant({ msg: "m1", at: iso(1), skill: { id: "t1", name: "plan" } })]);
    const old = new Date(SINCE - DAY);
    fs.utimesSync(file, old, old);
    expect((await readSkillEvents({ root, sinceMs: SINCE })).events).toEqual([]);
  });
});
