/** Cel, którego połączenia pokazują łuki (B15). */
export type Focus =
  | { kind: "none" }
  | { kind: "note"; index: number }
  | { kind: "hex"; id: string; ring: "projects" | "skills" }
  | { kind: "brain" };

/** `pinned`: zaznaczenie (notatka z panelu, mózg); `hover`: chwilowy cel pod kursorem. */
export type FocusState = { pinned: Focus; hover: Focus | null };

export type FocusEvent =
  /** Kursor nad celem albo nad niczym (`null`). */
  | { type: "hover"; target: Focus | null }
  /** Klik notatki lub heksu, wynik wyszukiwania, chip projektu albo skilla w panelu. */
  | { type: "select"; target: Focus }
  /** Klik ikony mózgu. */
  | { type: "toggleBrain" }
  /** Esc, klik tła, izolacja kategorii, klik bąbla przy mózgu, chipy „Projekty”/„Skille”, zamknięcie panelu. */
  | { type: "clear" };

const NONE: Focus = { kind: "none" };
export const NO_FOCUS: FocusState = { pinned: NONE, hover: null };

/** Heks nie jest przypinany (jak przed mózgiem): po zjechaniu kursorem wraca przypięty cel. */
export function reduceFocus(s: FocusState, e: FocusEvent): FocusState {
  switch (e.type) {
    case "hover":
      return { ...s, hover: e.target };
    case "select":
      return e.target.kind === "hex"
        ? { pinned: NONE, hover: e.target }
        : { pinned: e.target, hover: null };
    case "toggleBrain":
      return { pinned: s.pinned.kind === "brain" ? NONE : { kind: "brain" }, hover: null };
    case "clear":
      return NO_FOCUS;
  }
}

export function effectiveFocus(s: FocusState): Focus {
  return s.hover ?? s.pinned;
}
