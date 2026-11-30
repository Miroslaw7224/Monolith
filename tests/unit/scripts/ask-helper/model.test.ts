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
const taskSent = (stub: Stub) => sends(stub).some((c) => (c[2] ?? "").includes("[Rola:"));

describe("ask-helper.sh --tier grok (cursor)", () => {
  it("pasek pokazuje inny model: wysyła /model grok-4.7, a po zmianie paska zadanie", () => {
    const fx: HcFixtures = {
      read: { t1: BAR_COMPOSER },
      readAfter: {
        t1: [
          { after: "/model grok-4.7", screen: BAR_GROK },
          { after: "[Rola:", screen: DONE },
        ],
      },
    };
    const stub = makeHcStub(fx);
    const res = run(stub, [...ARGS, "cursor", "pytanie"]);
    expect(res.status).toBe(0);
    expect(sends(stub)).toContainEqual(["send", "t1", "/model grok-4.7"]);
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
    expect(sends(stub).some((c) => (c[2] ?? "").startsWith("/model"))).toBe(false);
  });

  it("okno wyboru zostaje otwarte (ID spoza okna wyboru): esc, kod 1, zadanie niewysłane", () => {
    const stub = makeHcStub({
      read: { t1: BAR_COMPOSER },
      readAfter: { t1: [{ after: "/model", screen: PICKER_EMPTY }] },
    });
    const res = run(stub, [...ARGS, "cursor", "pytanie"], { CURSOR_GROK: "grok-4.7-medium" });
    expect(res.status).toBe(1);
    expect(stub.calls()).toContainEqual(["keys", "t1", "esc"]);
    expect(taskSent(stub)).toBe(false);
    expect(res.stderr).toContain("grok-4.7-medium");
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
