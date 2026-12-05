// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const loadSkillEvents = vi.hoisted(() => vi.fn());
const listArsenal = vi.hoisted(() => vi.fn());

vi.mock("@/contexts/bc_map/repositories", () => ({ loadSkillEvents }));
vi.mock("@/contexts/bc_arsenal/services", () => ({ listArsenal }));

import { clearSkillsUsageCache, getSkillsUsage } from "@/contexts/bc_map/services/skillUsage";
import type { SkillEvent } from "@/lib/claude-logs/skill-usage";

const NOW = Date.parse("2026-12-05T12:00:00Z");
let n = 0;
const ev = (skill: string, tokens: number, source: SkillEvent["source"] = "tool"): SkillEvent => ({
  id: `e${(n += 1)}`,
  skill,
  at: NOW - 1000,
  tokens,
  source,
});
const skillEntry = (slug: string, name = slug) => ({ kind: "skill", slug, name });

beforeEach(() => {
  clearSkillsUsageCache();
  loadSkillEvents.mockReset();
  listArsenal.mockReset();
  listArsenal.mockReturnValue({ entries: [], targets: [], skipped: 0 });
  loadSkillEvents.mockResolvedValue({ events: [], warnings: 0 });
});

describe("getSkillsUsage", () => {
  it("zlicza użycia i tokeny per skill i sortuje malejąco po uses", async () => {
    loadSkillEvents.mockResolvedValue({
      events: [ev("b", 10), ev("a", 5), ev("a", 7), ev("a", 8)],
      warnings: 2,
    });
    const r = await getSkillsUsage(30, { now: NOW });
    expect(r.days).toBe(30);
    expect(r.warnings).toBe(2);
    expect(r.items).toEqual([
      { name: "a", slug: null, uses: 3, tokens: 20 },
      { name: "b", slug: null, uses: 1, tokens: 10 },
    ]);
  });

  it("dodaje skille Arsenału bez użyć z uses 0, po użytych", async () => {
    listArsenal.mockReturnValue({
      entries: [skillEntry("plan", "Plan"), { kind: "prompt", name: "x" }],
      targets: [],
      skipped: 0,
    });
    loadSkillEvents.mockResolvedValue({ events: [ev("inny", 1)], warnings: 0 });
    const r = await getSkillsUsage(7, { now: NOW });
    expect(r.items.map((i) => [i.name, i.slug, i.uses])).toEqual([
      ["inny", null, 1],
      ["Plan", "plan", 0],
    ]);
  });

  it("dopasowuje nazwę z logu do sluga Arsenału", async () => {
    listArsenal.mockReturnValue({
      entries: [skillEntry("segreguj-inbox", "Segreguj inbox")],
      targets: [],
      skipped: 0,
    });
    loadSkillEvents.mockResolvedValue({ events: [ev("segreguj-inbox", 4)], warnings: 0 });
    const r = await getSkillsUsage(30, { now: NOW });
    expect(r.items).toEqual([
      { name: "Segreguj inbox", slug: "segreguj-inbox", uses: 1, tokens: 4 },
    ]);
  });

  it("pomija polecenia (command) spoza Arsenału, ale zostawia wywołania narzędzia", async () => {
    loadSkillEvents.mockResolvedValue({
      events: [ev("clear", 1, "command"), ev("plugin:skill", 9, "tool")],
      warnings: 0,
    });
    const r = await getSkillsUsage(30, { now: NOW });
    expect(r.items.map((i) => i.name)).toEqual(["plugin:skill"]);
  });

  it("czyta logi od początku okna (7 dni = 7×24 h)", async () => {
    await getSkillsUsage(7, { now: NOW });
    expect(loadSkillEvents).toHaveBeenCalledWith(7, NOW);
  });

  it("trzyma wynik w cache, a refresh go pomija", async () => {
    await getSkillsUsage(30, { now: Date.now() });
    await getSkillsUsage(30, { now: Date.now() });
    expect(loadSkillEvents).toHaveBeenCalledTimes(1);
    await getSkillsUsage(30, { now: Date.now(), refresh: true });
    expect(loadSkillEvents).toHaveBeenCalledTimes(2);
  });

  it("zostawia polecenie wtyczki (z dwukropkiem) spoza Arsenału", async () => {
    loadSkillEvents.mockResolvedValue({
      events: [ev("agentic-sdlc:planning-from-spec", 3, "command"), ev("clear", 1, "command")],
      warnings: 0,
    });
    const r = await getSkillsUsage(30, { now: NOW });
    expect(r.items.map((i) => i.name)).toEqual(["agentic-sdlc:planning-from-spec"]);
  });

  it("równoległe wywołania współdzielą jeden odczyt logów", async () => {
    await Promise.all([
      getSkillsUsage(30, { now: Date.now() }),
      getSkillsUsage(30, { now: Date.now() }),
    ]);
    expect(loadSkillEvents).toHaveBeenCalledTimes(1);
  });
});
