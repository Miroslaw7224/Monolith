// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MapSkillsUsageQuerySchema, toSkillsUsageDto } from "@/contexts/bc_map/schemas";

describe("MapSkillsUsageQuerySchema", () => {
  it("domyślnie 30 dni", () => {
    expect(MapSkillsUsageQuerySchema.parse({}).days).toBe(30);
  });
  it("przyjmuje 7 jako liczbę", () => {
    expect(MapSkillsUsageQuerySchema.parse({ days: "7" }).days).toBe(7);
  });
  it("odrzuca inną liczbę dni", () => {
    expect(MapSkillsUsageQuerySchema.safeParse({ days: "5" }).success).toBe(false);
  });
  it("refresh=1 daje true", () => {
    expect(MapSkillsUsageQuerySchema.parse({ refresh: "1" }).refresh).toBe(true);
  });
});

describe("toSkillsUsageDto", () => {
  const usage = {
    days: 30 as const,
    warnings: 1,
    items: [
      { name: "a", slug: "a", uses: 4, tokens: 1000 },
      { name: "b", slug: null, uses: 0, tokens: 0 },
    ],
  };
  it("liczy średnią na użycie i tokeny tygodniowo", () => {
    const dto = toSkillsUsageDto(usage);
    expect(dto.items[0]).toEqual({
      name: "a",
      slug: "a",
      uses: 4,
      tokens: 1000,
      tokensPerRun: 250,
      tokensPerWeek: Math.round(1000 / (30 / 7)),
    });
  });
  it("przy uses 0 daje tokensPerRun 0 bez dzielenia przez zero", () => {
    expect(toSkillsUsageDto(usage).items[1].tokensPerRun).toBe(0);
  });
  it("sumuje użycia i tokeny", () => {
    const dto = toSkillsUsageDto(usage);
    expect(dto).toMatchObject({ days: 30, totalUses: 4, totalTokens: 1000, warnings: 1 });
  });
});
