// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/reminders/route";
import { POST as DONE } from "@/app/api/reminders/[id]/done/route";
import { setupTempVault } from "../../helpers/tempVault";

const vault = setupTempVault();
const FILE = "Reminders/reminders.yaml";
const post = (id: string) =>
  new NextRequest(`http://127.0.0.1:3100/api/reminders/${id}/done`, { method: "POST" });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2027, 0, 6, 12));
  vault.write(
    FILE,
    `reminders:
  - id: audyt-workspace
    name: Audyt workspace
    every: 1m
    next: 2027-01-03
    hint: /audyt-workspace
`
  );
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/reminders", () => {
  it("returns due reminders as DTO", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      reminders: [
        {
          id: "audyt-workspace",
          name: "Audyt workspace",
          hint: "/audyt-workspace",
          next: "2027-01-03",
          daysOverdue: 3,
        },
      ],
    });
  });
});

describe("POST /api/reminders/[id]/done", () => {
  it("sets next to today plus interval", async () => {
    const res = await DONE(post("audyt-workspace"), ctx("audyt-workspace"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      id: "audyt-workspace",
      next: "2027-02-06",
      daysOverdue: 0,
    });
    expect(vault.read(FILE)).toContain('next: "2027-02-06"');
  });

  it("unknown id gives 404 and keeps file", async () => {
    const before = vault.read(FILE);
    const res = await DONE(post("brak"), ctx("brak"));
    expect(res.status).toBe(404);
    expect(vault.read(FILE)).toBe(before);
  });
});
