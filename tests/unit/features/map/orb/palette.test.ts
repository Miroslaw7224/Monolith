// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  BACKGROUND,
  CATEGORY_COLORS,
  FALLBACK_COLORS,
  colorOf,
  hashString,
} from "@/src/features/map/orb/palette";

const KNOWN = [
  "ai-tools",
  "dev-tools",
  "testing",
  "concepts",
  "ai-security",
  "databases",
  "deployment",
  "llm-api",
  "methodology",
  "architecture",
  "monitoring",
  "chain",
  "template",
  "ai-2030",
  "inne",
];

describe("palette", () => {
  it("ma różne kolory dla wszystkich obecnych kategorii", () => {
    expect(Object.keys(CATEGORY_COLORS).sort()).toEqual([...KNOWN].sort());
    expect(new Set(Object.values(CATEGORY_COLORS)).size).toBe(KNOWN.length);
  });

  it("inne jest białe, tło prawie czarne", () => {
    expect(colorOf("inne")).toBe("#ffffff");
    expect(BACKGROUND).toBe("#07080c");
  });

  it("nieznana kategoria dostaje stały kolor z listy zapasowej", () => {
    const c = colorOf("nowa-kategoria");
    expect(colorOf("nowa-kategoria")).toBe(c);
    expect(FALLBACK_COLORS).toContain(c);
  });

  it("nie rozróżnia wielkości liter", () => {
    expect(colorOf("AI-Tools")).toBe(colorOf("ai-tools"));
  });

  it("hashString jest deterministyczny i 32-bitowy bez znaku", () => {
    expect(hashString("abc")).toBe(hashString("abc"));
    expect(hashString("abc")).not.toBe(hashString("abd"));
    expect(hashString("x")).toBeGreaterThanOrEqual(0);
    expect(hashString("x")).toBeLessThan(2 ** 32);
  });
});
