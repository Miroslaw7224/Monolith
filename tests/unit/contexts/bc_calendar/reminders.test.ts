// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as TasksServices from "@/contexts/bc_tasks/services";
import { setupTempVault } from "../../helpers/tempVault";

const mockGetTasks = vi.hoisted(() => vi.fn<typeof TasksServices.getTasks>());
vi.mock(
  "@/contexts/bc_tasks/services",
  () => ({ getTasks: mockGetTasks }) satisfies Partial<typeof TasksServices>
);

import { getCalendarEvents } from "@/contexts/bc_calendar/services";

const vault = setupTempVault();
const REMINDERS = "Reminders/reminders.yaml";
const JAN = "Calendar/2027-01.yaml";
const JAN_EVENTS = `version: 1
events:
  - id: ev1
    date: "2027-01-10"
    start_minutes: 540
    duration_minutes: 60
    title: Praca
    tags: []
    color: "#3B82F6"
    type: work
`;
const range = { startDate: "2027-01-01", endDate: "2027-01-31" };
const seedReminder = (next: string) =>
  vault.write(
    REMINDERS,
    `reminders:\n  - id: audyt-workspace\n    name: Audyt workspace\n    every: 1m\n    next: "${next}"\n`
  );

beforeEach(() => {
  mockGetTasks.mockReset();
  mockGetTasks.mockResolvedValue([]);
  vault.write(JAN, JAN_EVENTS);
});

describe("calendar: reminders", () => {
  it("adds reminder as read-only entry on its next date", async () => {
    seedReminder("2027-01-03");
    const entries = await getCalendarEvents(range);
    expect(entries.find((e) => e.type === "reminder")).toMatchObject({
      id: "reminder:audyt-workspace",
      date: "2027-01-03",
      title: "Audyt workspace",
      start_minutes: 17 * 60,
      duration_minutes: 30,
      type: "reminder",
      color: "#eab308",
    });
    expect(vault.read(JAN)).toBe(JAN_EVENTS);
  });

  it("skips reminder outside the range", async () => {
    seedReminder("2027-02-03");
    const entries = await getCalendarEvents(range);
    expect(entries.map((e) => e.id)).toEqual(["ev1"]);
  });

  it("missing reminders file leaves events unchanged", async () => {
    expect((await getCalendarEvents(range)).map((e) => e.id)).toEqual(["ev1"]);
  });

  it("broken reminders file still returns events", async () => {
    vault.write(REMINDERS, "reminders: [\n");
    expect((await getCalendarEvents(range)).map((e) => e.id)).toEqual(["ev1"]);
  });
});
