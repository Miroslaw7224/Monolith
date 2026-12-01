// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  NO_FOCUS,
  effectiveFocus,
  reduceFocus,
  type FocusEvent,
  type FocusState,
} from "@/src/features/map/orb/focus";

const run = (events: FocusEvent[], from: FocusState = NO_FOCUS): FocusState =>
  events.reduce(reduceFocus, from);

const hex = { kind: "hex", id: "monolith", ring: "projects" } as const;
const brain: FocusEvent = { type: "toggleBrain" };

describe("reduceFocus", () => {
  it("mózg wraca po zjechaniu z heksu", () => {
    const s = run([brain, { type: "hover", target: hex }]);
    expect(effectiveFocus(s)).toEqual(hex);
    expect(effectiveFocus(run([{ type: "hover", target: null }], s))).toEqual({ kind: "brain" });
  });

  it("clear (Esc, tło, izolacja, chip) zamyka mózg", () => {
    expect(effectiveFocus(run([brain, { type: "clear" }]))).toEqual({ kind: "none" });
  });

  it("ponowny klik ikony zamyka mózg", () => {
    expect(effectiveFocus(run([brain, brain]))).toEqual({ kind: "none" });
  });

  it("wybór notatki przy mózgu: notatka przypięta", () => {
    const s = run([brain, { type: "select", target: { kind: "note", index: 3 } }]);
    expect(s.pinned).toEqual({ kind: "note", index: 3 });
  });

  it("wybór heksu przy mózgu: heks chwilowy, nic przypięte", () => {
    const s = run([brain, { type: "select", target: hex }]);
    expect(s.pinned).toEqual({ kind: "none" });
    expect(effectiveFocus(s)).toEqual(hex);
  });

  it("przypięta notatka wraca po zjechaniu z innej", () => {
    const s = run([
      { type: "select", target: { kind: "note", index: 1 } },
      { type: "hover", target: { kind: "note", index: 2 } },
      { type: "hover", target: null },
    ]);
    expect(effectiveFocus(s)).toEqual({ kind: "note", index: 1 });
  });
});
