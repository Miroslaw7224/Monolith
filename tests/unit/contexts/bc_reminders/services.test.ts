// @vitest-environment node
import { describe, expect, it } from "vitest";
import { addEvery, dueReminders } from "@/contexts/bc_reminders/services";
import { setupTempVault } from "../../helpers/tempVault";

const vault = setupTempVault();

describe("addEvery", () => {
  it("adds one month", () => {
    expect(addEvery("2026-12-03", { n: 1, unit: "m" })).toBe("2027-01-03");
  });

  it("clamps day to end of shorter month", () => {
    expect(addEvery("2027-01-31", { n: 1, unit: "m" })).toBe("2027-02-28");
  });

  it("clamps to 29 February in leap year", () => {
    expect(addEvery("2028-01-31", { n: 1, unit: "m" })).toBe("2028-02-29");
  });

  it("adds weeks across year end", () => {
    expect(addEvery("2026-12-30", { n: 1, unit: "w" })).toBe("2027-01-06");
  });

  it("adds days across year end", () => {
    expect(addEvery("2026-12-31", { n: 2, unit: "d" })).toBe("2027-01-02");
  });
});

describe("dueReminders", () => {
  const seed = () =>
    vault.write(
      "Reminders/reminders.yaml",
      `reminders:
  - id: later
    name: Later
    every: 1m
    next: 2027-02-01
  - id: audyt-workspace
    name: Audyt workspace
    every: 1m
    next: 2027-01-03
  - id: today
    name: Today
    every: 1w
    next: 2027-01-06
`
    );

  it("returns only due reminders sorted by next with days overdue", async () => {
    seed();
    const due = await dueReminders("2027-01-06");
    expect(due.map((r) => [r.id, r.daysOverdue])).toEqual([
      ["audyt-workspace", 3],
      ["today", 0],
    ]);
  });
});
