// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readReminders, setNext } from "@/contexts/bc_reminders/repositories";
import { setupTempVault } from "../../helpers/tempVault";

const vault = setupTempVault();
const FILE = "Reminders/reminders.yaml";

const TWO = `version: 1
reminders:
  - id: audyt-workspace
    name: Audyt workspace
    every: 1m
    next: "2027-01-03"
    hint: /audyt-workspace
  - id: focus
    name: Focus
    every: 1w
    next: "2027-01-05"
`;

describe("reminders repository", () => {
  it("missing file gives empty list", () => {
    expect(readReminders()).toEqual([]);
  });

  it("reads valid entry", () => {
    vault.write(FILE, TWO);
    expect(readReminders()[0]).toEqual({
      id: "audyt-workspace",
      name: "Audyt workspace",
      every: { n: 1, unit: "m" },
      next: "2027-01-03",
      hint: "/audyt-workspace",
    });
  });

  it("skips entries with missing name, bad every or bad next", () => {
    vault.write(
      FILE,
      `reminders:
  - id: ok
    name: Ok
    every: 2d
    next: 2027-01-03
  - id: noname
    every: 1m
    next: 2027-01-03
  - id: badevery
    name: Bad every
    every: 1x
    next: 2027-01-03
  - id: zero
    name: Zero
    every: 0m
    next: 2027-01-03
  - id: badnext
    name: Bad next
    every: 1m
    next: 3.01.2027
`
    );
    expect(readReminders().map((r) => r.id)).toEqual(["ok"]);
  });

  it("setNext changes only next of that entry", async () => {
    vault.write(FILE, TWO);
    expect(await setNext("audyt-workspace", "2027-02-05")).toBe(true);
    expect(vault.read(FILE)).toBe(`version: 1
reminders:
  - id: audyt-workspace
    name: Audyt workspace
    every: 1m
    next: "2027-02-05"
    hint: /audyt-workspace
  - id: focus
    name: Focus
    every: 1w
    next: "2027-01-05"
`);
  });

  it("setNext with unknown id returns false and keeps file", async () => {
    vault.write(FILE, TWO);
    expect(await setNext("brak", "2027-02-05")).toBe(false);
    expect(vault.read(FILE)).toBe(TWO);
  });
});
