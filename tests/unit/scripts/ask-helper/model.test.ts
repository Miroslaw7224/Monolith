// @vitest-environment node
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { type HcFixtures, makeHcStub } from "../helpers/hc-stub";

const SCRIPT = path.join(process.cwd(), "scripts/ask-helper.sh");

type Stub = ReturnType<typeof makeHcStub>;

function run(stub: Stub, args: string[], env: Record<string, string> = {}) {
  const res = spawnSync("bash", [SCRIPT, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...stub.env,
      ASK_HELPER_START_WAIT: "0",
      ASK_HELPER_POLL_SEC: "0.05",
      ASK_HELPER_UI_WAIT: "0",
      ...env,
    },
    timeout: 60_000,
  });
  return { status: res.status, stdout: res.stdout, stderr: res.stderr };
}

// Pasek Cursora (stopka panelu) i okno wyboru modelu, przepisane z żywego panelu (2026-11-30).
const BAR_COMPOSER =
  "  → Add a follow-up\n  Composer 2.5 · 9.2%\n  ~/projects/Brain_7224/Monolith · main";
const BAR_GROK =
  "  → Add a follow-up\n  Grok 4.7 256K High · 9.2%\n  ~/projects/Brain_7224/Monolith · main";
const PICKER_EMPTY = [
  ' Models matching "grok-4.7-medium" (no matches)                         Max mode: OFF',
  "",
  " Filter: grok-4.7-medium",
  "",
  "",
  " Type to filter • Enter to select • Tab to edit",
].join("\n");
const DONE = `[Rola: doradca] pytanie ({{NONCE}})\n=== WYNIK ===\nok\n${BAR_GROK}`;

const ARGS = ["--target", "t1", "--keep", "--timeout", "5", "--tier", "grok"];
const sends = (stub: Stub) => stub.calls().filter((c) => c[0] === "send");
// Komendy slash idą klawiszami (hc send opakowuje tekst w <hc from=...> i panel bierze go za wiadomość do modelu):
// to, co pomocnik dostał wpisane, w kolejności wpisywania.
const typed = (stub: Stub) =>
  stub
    .calls()
    .filter((c) => c[0] === "keys")
    .map((c) =>
      c
        .slice(2)
        .map((k) => (k === "space" ? " " : k.length === 1 ? k : `<${k}>`))
        .join("")
    )
    .join("");
const taskSent = (stub: Stub) => sends(stub).some((c) => (c[2] ?? "").includes("[Rola:"));

describe("ask-helper.sh --tier grok (cursor)", () => {
  it("pasek po /model dalej pokazuje stary model (nieznane ID): esc, kod 1, zadanie niewysłane", () => {
    const stub = makeHcStub({ read: { t1: BAR_COMPOSER } });
    const res = run(stub, [...ARGS, "cursor", "pytanie"]);
    expect(res.status).toBe(1);
    expect(stub.calls()).toContainEqual(["keys", "t1", "esc"]);
    expect(taskSent(stub)).toBe(false);
    expect(res.stderr).toContain("Grok 4.7");
  });

  it("pasek pokazuje inny model: wpisuje /model grok-4.7 klawiszami, a po zmianie paska wysyła zadanie", () => {
    const fx: HcFixtures = {
      read: { t1: BAR_COMPOSER },
      readAfter: {
        t1: [
          { after: "g r o k - 4 . 7", screen: BAR_GROK },
          { after: "[Rola:", screen: DONE },
        ],
      },
    };
    const stub = makeHcStub(fx);
    const res = run(stub, [...ARGS, "cursor", "pytanie"]);
    expect(res.status).toBe(0);
    expect(typed(stub)).toBe("/model grok-4.7<enter>");
    expect(sends(stub).some((c) => (c[2] ?? "").startsWith("/model"))).toBe(false);
    expect(taskSent(stub)).toBe(true);
    expect(res.stdout).toContain("ok");
  });

  it("pasek już pokazuje Grok 4.7: nie zmienia modelu", () => {
    const stub = makeHcStub({
      read: { t1: BAR_GROK },
      readAfter: { t1: [{ after: "[Rola:", screen: DONE }] },
    });
    const res = run(stub, [...ARGS, "cursor", "pytanie"]);
    expect(res.status).toBe(0);
    expect(typed(stub)).toBe("");
  });

  it("okno wyboru zostaje otwarte (ID spoza okna wyboru): esc, kod 1, zadanie niewysłane", () => {
    const stub = makeHcStub({
      read: { t1: BAR_COMPOSER },
      readAfter: { t1: [{ after: "m o d e l", screen: PICKER_EMPTY }] },
    });
    const res = run(stub, [...ARGS, "cursor", "pytanie"], { CURSOR_GROK: "grok-4.7-medium" });
    expect(res.status).toBe(1);
    expect(stub.calls()).toContainEqual(["keys", "t1", "esc"]);
    expect(taskSent(stub)).toBe(false);
    expect(res.stderr).toContain("grok-4.7-medium");
  });
});

// Pasek agy i okno wyboru bez trafień (komunikat z żywego panelu, 2026-12-01).
const AGY_BAR_OLD = "> \n  Gemini 4 Carbon · high";
const AGY_BAR_NEW = "> \n  Gemini 4 Hydrogen · high";
const AGY_PICKER_EMPTY = '  Select model\n  > nieznany\n  No models match "nieznany"';
const AGY_ARGS = ["--target", "t1", "--keep", "--timeout", "5", "--tier", "deep"];

describe("ask-helper.sh --tier (agy): okno wyboru modelu", () => {
  it("brak trafienia w oknie wyboru: esc, kod 1, zadanie niewysłane", () => {
    const stub = makeHcStub({
      read: { t1: AGY_BAR_OLD },
      readAfter: { t1: [{ after: "n i e z n a n y", screen: AGY_PICKER_EMPTY }] },
    });
    const res = run(stub, [...AGY_ARGS, "agy", "pytanie"], { AGY_DEEP_TAG: "Nieznany" });
    expect(res.status).toBe(1);
    expect(stub.calls()).toContainEqual(["keys", "t1", "esc"]);
    expect(taskSent(stub)).toBe(false);
    expect(res.stderr).toContain("Nieznany");
  });

  it("okno wyboru znalazło model: wysyła zadanie bez esc", () => {
    const stub = makeHcStub({
      read: { t1: AGY_BAR_OLD },
      readAfter: {
        t1: [
          { after: "h y d r o g e n", screen: AGY_BAR_NEW },
          { after: "[Rola:", screen: `{{NONCE}}\n=== WYNIK ===\nok\n${AGY_BAR_NEW}` },
        ],
      },
    });
    const res = run(stub, [...AGY_ARGS, "agy", "pytanie"], { AGY_DEEP_TAG: "Hydrogen" });
    expect(res.status).toBe(0);
    expect(stub.calls()).not.toContainEqual(["keys", "t1", "esc"]);
    expect(taskSent(stub)).toBe(true);
  });
});

describe("ask-helper.sh: domyślny tier (bez --tier)", () => {
  const AUTO = ["--target", "t1", "--keep", "--timeout", "5"];
  const answered = (bar: string) => ({
    read: { t1: bar },
    readAfter: { t1: [{ after: "[Rola:", screen: `{{NONCE}}\n=== WYNIK ===\nok\n${bar}` }] },
  });

  it.each(["review", "advice", "task"])("agy, rola %s: nie rusza modelu z panelu", (role) => {
    const stub = makeHcStub(answered(AGY_BAR_OLD));
    const res = run(stub, [...AUTO, "--role", role, "agy", "pytanie"]);
    expect(res.status).toBe(0);
    expect(stub.calls().filter((c) => c[0] === "keys")).toEqual([]);
    expect(taskSent(stub)).toBe(true);
  });

  it.each([
    ["light", "AGY_LIGHT_TAG"],
    ["deep", "AGY_DEEP_TAG"],
  ])("agy --tier %s bez %s: kod 1, nic nie wysyła", (tier, variable) => {
    const stub = makeHcStub({ read: { t1: AGY_BAR_OLD } });
    const res = run(stub, [...AUTO, "--tier", tier, "agy", "pytanie"], { [variable]: "" });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain(variable);
    expect(stub.calls()).toEqual([]);
  });

  it.each([
    ["review", "/model auto<enter>", "  → Add a follow-up\n  Auto · 9.2%"],
    ["advice", "/model composer-2.5<enter>", BAR_COMPOSER],
  ])("cursor, rola %s: nadal przełącza, klawiszami (%s)", (role, command, bar) => {
    const stub = makeHcStub({
      read: { t1: BAR_GROK },
      readAfter: {
        t1: [
          { after: "m o d e l", screen: bar },
          { after: "[Rola:", screen: `{{NONCE}}\n=== WYNIK ===\nok\n${bar}` },
        ],
      },
    });
    run(stub, [...AUTO, "--role", role, "cursor", "pytanie"]);
    expect(typed(stub)).toBe(command);
  });

  // Grok CLI pokazuje zajętość kontekstu w nagłówku, np. "90k / 200k", a nie "· N%" w stopce.
  const withHeader = (used: string) =>
    `  docs/x ~/p/Monolith        ${used} │ [Dashboard]\n\n  ...\n  Composer 2.5 · auto-review`;
  it.each([
    ["90k / 200k", "/clear<enter>"],
    ["1.2M / 2M", "/clear<enter>"],
    ["23k / 200k", ""],
  ])("cursor, nagłówek %s: auto-czyszczenie od 40%% kontekstu", (used, expected) => {
    const screen = withHeader(used);
    const stub = makeHcStub({
      read: { t1: screen },
      readAfter: { t1: [{ after: "[Rola:", screen: `{{NONCE}}\n=== WYNIK ===\nok\n${screen}` }] },
    });
    const res = run(stub, [
      "--target",
      "t1",
      "--timeout",
      "5",
      "--tier",
      "none",
      "cursor",
      "pytanie",
    ]);
    expect(res.status).toBe(0);
    expect(typed(stub)).toBe(expected);
  });

  it("cursor --fresh: /clear też klawiszami, nie przez hc send", () => {
    const stub = makeHcStub(answered(BAR_COMPOSER));
    const res = run(stub, [
      "--target",
      "t1",
      "--fresh",
      "--timeout",
      "5",
      "--tier",
      "none",
      "cursor",
      "pytanie",
    ]);
    expect(res.status).toBe(0);
    expect(typed(stub)).toBe("/clear<enter>");
    expect(sends(stub).some((c) => (c[2] ?? "").startsWith("/clear"))).toBe(false);
  });
});

describe("ask-helper.sh --tier: walidacja", () => {
  it("agy nie ma tieru grok: kod 1, nic nie wysyła", () => {
    const stub = makeHcStub({ read: { t1: "" } });
    const res = run(stub, [...ARGS, "agy", "pytanie"]);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("grok");
    expect(stub.calls()).toEqual([]);
  });

  it("nieznany tier: kod 1, nic nie wysyła", () => {
    const stub = makeHcStub({ read: { t1: "" } });
    const res = run(stub, ["--target", "t1", "--tier", "ciezki", "cursor", "pytanie"]);
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("ciezki");
    expect(stub.calls()).toEqual([]);
  });
});
