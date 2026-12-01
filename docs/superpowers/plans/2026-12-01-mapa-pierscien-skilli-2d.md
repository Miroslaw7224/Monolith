# Pierścień skilli wokół mózgu (mapa 2D) – plan implementacji

> **Nieaktualny (2026-12-01):** plan pierwszej wersji (jeden pierścień na 0,33·r, rdzeń 0,40). Wykonany, potem
> przerobiony bez planu przy dopracowaniu wyglądu z użytkownikiem; stan końcowy opisuje
> `docs/superpowers/specs/2026-12-01-mapa-pierscien-skilli-2d-design.md`.

> **For agentic workers:** Implement this plan task-by-task with the `subagent-driven-development` or `executing-plans` skill. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** W mapie 2D skille tworzą pierścień pomarańczowych kropek (kropka = skill) między ikoną mózgu a notatkami; 3D bez zmian.

**Architecture:** Czysta funkcja `skillDots2d` (pozycje kropek i środki łuków kategorii) w `rings2d.ts` służy dwóm
konsumentom: `Rings` (heks kategorii w 2D jedzie do środka łuku i gaśnie, więc łuki trafiają w pierścień) oraz nowy
komponent DOM `SkillRing2d` (kropki, okrąg, podpis, hover, klik), napędzany klatkami sceny jak `BrainOverlay`.
Pusty rdzeń rośnie do 0,40 i włącza się także przy samych skillach.

**Tech Stack:** TypeScript, React 18, three.js, Vitest + Testing Library, Playwright.

Spec: `docs/superpowers/specs/2026-12-01-mapa-pierscien-skilli-2d-design.md`.

---

## Mapa plików

- `src/features/map/orb/rings2d.ts`: `SKILL_RING_2D`, `skillDots2d` (Task 1).
- `src/features/map/orb/layouts/core.ts`, `layouts/pack2d.ts`, `layouts/force2d.ts`: `BRAIN_CORE = 0.40`, `hasCore` (Task 2).
- `src/features/map/orb/scene/OrbScene.ts`, `BrainOverlay.tsx`: słuchacze klatek zamiast jednego `onFrame`, `skillRingRadiusPx` (Task 3).
- `src/features/map/orb/scene/rings.ts`: heksy skilli w 2D (Task 4).
- `src/features/map/orb/SkillRing2d.tsx`, `orb.css`, `src/i18n/locales/{pl,en}/map.ts` (Task 5).
- `src/features/map/orb/KnowledgeMap.tsx` (Task 6).
- `tests/e2e/map-orb.spec.ts` (Task 7).

## Odstępstwo doprecyzowane przy planie

Promień pierścienia w px = `max(0,33·r·pxPerUnit, brainLeafRadiusPx() + 22)`: liście mózgu mają minimum 72 px, więc
przy małym zoomie pierścień nie może wejść na liście. Łuki kończą się wtedy w punkcie świata 0,33·r (różnica kilku px).

---

### Task 1: `skillDots2d`

**Files:** Modify `src/features/map/orb/rings2d.ts`; Test `tests/unit/features/map/orb/skillDots2d.test.ts` (nowy).

- [ ] **Step 1: test (czerwony)**

```ts
import { describe, expect, it } from "vitest";
import { SKILL_RING_2D, skillDots2d } from "@/src/features/map/orb/rings2d";

const ang = (p: { x: number; y: number }) => Math.atan2(p.y, p.x);

describe("skillDots2d", () => {
  it("promień pierścienia: 0,33 układu", () => {
    expect(SKILL_RING_2D).toBe(0.33);
  });

  it("dwie kategorie po 2: N = 6, przerwy między kategoriami, pierwsza na górze", () => {
    const { dots } = skillDots2d(
      [
        { id: "a", count: 2 },
        { id: "b", count: 2 },
      ],
      100
    );
    expect(dots.map((d) => [d.groupId, d.index])).toEqual([
      ["a", 0],
      ["a", 1],
      ["b", 0],
      ["b", 1],
    ]);
    expect(dots[0].x).toBeCloseTo(0, 6);
    expect(dots[0].y).toBeCloseTo(100, 6);
    for (const d of dots) expect(Math.hypot(d.x, d.y)).toBeCloseTo(100, 6);
    // a1 = pozycja 1 (30°), b0 = pozycja 3 (−90°): dwa kroki po 60°.
    expect(dots[1].x).toBeCloseTo(100 * Math.cos(Math.PI / 6), 6);
    expect(dots[2].x).toBeCloseTo(0, 6);
    expect(dots[2].y).toBeCloseTo(-100, 6);
  });

  it("jedna kategoria: bez przerw", () => {
    const { dots } = skillDots2d([{ id: "a", count: 3 }], 10);
    expect(ang(dots[1]) - ang(dots[0])).toBeCloseTo((-2 * Math.PI) / 3, 6);
  });

  it("kategoria bez skilli pomijana", () => {
    const { dots, centers } = skillDots2d(
      [
        { id: "a", count: 0 },
        { id: "b", count: 2 },
      ],
      10
    );
    expect(dots).toHaveLength(2);
    expect(centers.has("a")).toBe(false);
    expect(centers.has("b")).toBe(true);
  });

  it("środek łuku: kąt średni pierwszej i ostatniej kropki, na okręgu", () => {
    const { centers } = skillDots2d(
      [
        { id: "a", count: 2 },
        { id: "b", count: 2 },
      ],
      100
    );
    const c = centers.get("a")!;
    expect(Math.hypot(c.x, c.y)).toBeCloseTo(100, 6);
    expect(ang(c)).toBeCloseTo(Math.PI / 2 - Math.PI / 6, 6);
  });

  it("zero skilli: puste", () => {
    const r = skillDots2d([], 100);
    expect(r.dots).toEqual([]);
    expect(r.centers.size).toBe(0);
  });
});
```

- [ ] **Step 2:** `npx vitest run tests/unit/features/map/orb/skillDots2d.test.ts` → FAIL (brak eksportu).
- [ ] **Step 3: implementacja** (dopisać do `rings2d.ts`)

```ts
/** Promień pierścienia skilli w 2D (P4), ułamek promienia układu. */
export const SKILL_RING_2D = 0.33;

export type SkillDot2d = { groupId: string; index: number; x: number; y: number };

/**
 * P5/P6: kropki skilli na okręgu `radius`, kolejność kategorii i skilli; między kategoriami (także ostatnią a pierwszą)
 * jedna pusta pozycja, gdy kategorii jest więcej niż jedna. Pierwsza na górze, dalej zgodnie z ruchem wskazówek.
 */
export function skillDots2d(
  groups: readonly { id: string; count: number }[],
  radius: number
): { dots: SkillDot2d[]; centers: Map<string, { x: number; y: number }> } {
  const used = groups.filter((g) => g.count > 0);
  const total = used.reduce((s, g) => s + g.count, 0);
  const n = total + (used.length > 1 ? used.length : 0);
  const angle = (k: number) => Math.PI / 2 - (k * 2 * Math.PI) / n;
  const dots: SkillDot2d[] = [];
  const centers = new Map<string, { x: number; y: number }>();
  let k = 0;
  for (const g of used) {
    const first = k;
    for (let j = 0; j < g.count; j += 1, k += 1)
      dots.push({
        groupId: g.id,
        index: j,
        x: radius * Math.cos(angle(k)),
        y: radius * Math.sin(angle(k)),
      });
    const mid = (angle(first) + angle(k - 1)) / 2;
    centers.set(g.id, { x: radius * Math.cos(mid), y: radius * Math.sin(mid) });
    if (used.length > 1) k += 1;
  }
  return { dots, centers };
}
```

- [ ] **Step 4:** ten sam test → PASS.
- [ ] **Step 5:** commit `feat(map): układ kropek pierścienia skilli 2D`.

### Task 2: rdzeń 0,40 i `hasCore`

**Files:** Modify `layouts/core.ts`, `layouts/pack2d.ts:47`, `layouts/force2d.ts:71`; Test `tests/unit/features/map/orb/coreCases.ts`.

- [ ] **Step 1: test** – w `describeCore` zmienić ostatni przypadek i dodać dwa:

```ts
it("bez mózgu, ze skillami: rdzeń jest", () => {
  expectCore(layout(toOrbGraph({ ...makeMockGraph(300, 7), brain: null })));
});

it("bez mózgu i bez skilli: wynik jak bez pól brain i skills", () => {
  const dto = { ...makeMockGraph(300, 7), skills: [] };
  expect(layout(toOrbGraph({ ...dto, brain: null }))).toEqual(
    layout(toOrbGraph({ ...dto, skills: undefined }))
  );
});

it("BRAIN_CORE = 0,40", () => {
  expect(BRAIN_CORE).toBe(0.4);
});
```

Przypadek „bez mózgu, ze skillami” zastępuje dawny „bez mózgu: wynik jak bez pola brain” (mock ma skille).

- [ ] **Step 2:** `npx vitest run tests/unit/features/map/orb/pack2d.test.ts tests/unit/features/map/orb/force2d.test.ts` → FAIL.
- [ ] **Step 3:** w `core.ts`: `BRAIN_CORE = 0.4` (komentarz: P3, spec pierścienia skilli) oraz

```ts
import type { OrbGraph } from "../model";

/** P3: pusty rdzeń, gdy jest mózg albo choć jeden skill (pierścień skilli). */
export function hasCore(g: Pick<OrbGraph, "brain" | "skills">): boolean {
  return g.brain !== null || g.skills.some((s) => s.skills.length > 0);
}
```

W `pack2d.ts` i `force2d.ts`: `if (g.brain)` → `if (hasCore(g))`.

- [ ] **Step 4:** testy z kroku 2 + `core.test.ts` → PASS.
- [ ] **Step 5:** commit `feat(map): pusty rdzeń 0,40 także przy samych skillach`.

### Task 3: słuchacze klatek i promień pierścienia w px

**Files:** Modify `scene/OrbScene.ts:119,388,676`, `BrainOverlay.tsx`, `tests/unit/features/map/orb/BrainOverlay.test.tsx`.

`onFrame` ma jedno miejsce, a klatek potrzebują teraz dwie nakładki.

- [ ] **Step 1:** w teście `BrainOverlay` atrapa sceny dostaje `addFrameListener` (zbiór słuchaczy), `frame` woła wszystkie:

```ts
function fakeScene(mode: "2d" | "3d", mix: number) {
  const listeners = new Set<() => void>();
  return {
    currentMode: mode,
    mix,
    project: (_p: THREE.Vector3, out: THREE.Vector3) => out.set(100, 80, 0),
    brainLeafRadiusPx: () => 40,
    addFrameListener: (fn: () => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    tick: () => listeners.forEach((fn) => fn()),
  };
}
const frame = (scene: { tick(): void }) => act(() => scene.tick());
```

(Pozostałe użycia `frame(scene)` bez zmian.) Uruchomić → FAIL (typ / brak wywołań).

- [ ] **Step 2:** `OrbScene`: zamiast `onFrame` pole `private readonly frameListeners = new Set<() => void>()`,
      metoda `addFrameListener(fn: () => void): () => void` (dodaje, zwraca usunięcie), w pętli
      `for (const fn of this.frameListeners) fn();`. Nowa metoda:

```ts
  /** P4: promień pierścienia skilli w px; nie wchodzi na liście mózgu (min. 72 px). */
  skillRingRadiusPx(): number {
    const px = SKILL_RING_2D * this.radius2d * this.pxPerUnitAt(new THREE.Vector3());
    return Math.max(px, this.brainLeafRadiusPx() + 22);
  }
```

`BrainScene`: `addFrameListener(fn: () => void): () => void` zamiast `onFrame`; efekt w `BrainOverlay`:
`return scene.addFrameListener(handler);`.

- [ ] **Step 3:** `npx vitest run tests/unit/features/map/orb/BrainOverlay.test.tsx` → PASS; `npx tsc --noEmit` czysto.
- [ ] **Step 4:** commit `refactor(map): wielu słuchaczy klatek sceny`.

### Task 4: heksy kategorii w 2D jadą do pierścienia

**Files:** Modify `scene/rings.ts`, `KnowledgeMap.tsx:212` (przekazanie `count`).

Bez testu jednostkowego (WebGL); sprawdzenie w e2e i ręcznie.

- [ ] **Step 1:** `RingItem` dostaje `count?: number` (liczba skilli kategorii). W `KnowledgeMap`:
      `skills: orb.skills.map((g) => ({ id: g.id, label: g.label, count: g.skills.length }))`.
- [ ] **Step 2:** w konstruktorze `Rings`: `this.skillCenters = skillDots2d(input.skills.map((s) => ({ id: s.id, count: s.count ?? 0 })), 1).centers;`.
- [ ] **Step 3:** w `update`, dla `ring.kind === "skills"`:
  - `m2.opacity = 0` (okrąg 2D skilli zastępuje pierścień kropek);
  - cel 2D heksu: `c = this.skillCenters.get(hex.item.id)`; `p2.set(c.x * R, c.y * R, 0)` dla `R = SKILL_RING_2D * radius2d`, przy braku `c` dzisiejsze `flat[hex.k]`;
  - `hex.sprite.material.opacity *= 1 - mix`;
  - `this.skillsLabel.material.opacity = 0.8 * a * (1 - mix)`.
    Zapamiętać `this.mix = mix`.
- [ ] **Step 4:** `screenTargets`: pominąć pierścień skilli, gdy `this.mix > 0.5`.
- [ ] **Step 5:** `npx tsc --noEmit`, `npx vitest run tests/unit/features/map` → PASS; commit `feat(map): heksy skilli w 2D zjeżdżają do pierścienia wokół mózgu`.

### Task 5: komponent `SkillRing2d`

**Files:** Create `src/features/map/orb/SkillRing2d.tsx`, test `tests/unit/features/map/orb/SkillRing2d.test.tsx`; Modify `orb.css`, `src/i18n/locales/pl/map.ts`, `src/i18n/locales/en/map.ts`.

Interfejs:

```ts
export type SkillRingScene = {
  readonly currentMode: "2d" | "3d";
  readonly mix: number;
  project(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  skillRingRadiusPx(): number;
  addFrameListener(fn: () => void): () => void;
};
type Props = {
  scene: SkillRingScene | null;
  groups: MapSkillGroupDto[];
  /** P12: kategoria zaznaczona z zewnątrz (panel kategorii). */
  activeGroup: string | null;
  onHover: (groupId: string | null) => void;
  onPreview: (slug: string, name: string) => void;
};
```

i18n: `orbSkillDot: "Skill: {{name}} ({{group}})"` (pl i en tak samo).

- [ ] **Step 1: test (czerwony)** – atrapa sceny jak w Task 3 (`skillRingRadiusPx: () => 50`), grupy:
      `a` (label „Planowanie”, skille `s1` „Pisanie planów”, `s2` „Plan B”), `b` (label „Git”, skill `s3` „Commit”).
      Przypadki:
  1. `scene: null` albo `groups: []` → pusty kontener;
  2. `mix = 0.5` po klatce → brak przycisków `Skill: …`; `mix = 1` po klatce → 3 przyciski, pierwszy `Skill: Pisanie planów (Planowanie)`;
  3. klik `Skill: Commit (Git)` → `onPreview("s3", "Commit")`;
  4. hover `Skill: Plan B (Planowanie)` → `onHover("a")`, widoczny podpis „Plan B · Planowanie”; unhover → `onHover(null)`;
  5. `activeGroup = "b"` → przycisk `Commit` ma klasę `is-active`, `Pisanie planów` nie;
  6. pozycja: pierwszy przycisk ma `transform: translate(0px, -50px)` (góra okręgu, oś y ekranu w dół).
- [ ] **Step 2:** uruchomić → FAIL.
- [ ] **Step 3: implementacja.** Wzór `BrainOverlay`: `visible` w stanie, ustawiane w słuchaczu klatek
      (`currentMode === "2d" && mix > 0.99`); środek `project(origin)` → `translate` kontenera `.orb-skills__center`;
      `R = skillRingRadiusPx()`; kropki z `skillDots2d(groups.map(g => ({ id: g.id, count: g.skills.length })), 1)`,
      pozycja kropki `translate(${x * R}px, ${-y * R}px)`; okrąg SVG `<circle r={R}>` (atrybut ustawiany w klatce);
      podpis `.orb-skills__title` (`t("map:orbSkills")`) na `translate(0, -R - 16px)`. Przycisk kropki:
      `aria-label`, `onClick` → `onPreview`, `onMouseEnter` → `setHovered(i)` + `onHover(groupId)`,
      `onMouseLeave` → `setHovered(null)` + `onHover(null)`; klasa `is-active`, gdy jego kategoria = `hovered`-owa albo `activeGroup`;
      kontener `.orb-skills` z klasą `has-active`, gdy jest aktywna kategoria (pozostałe kropki przygaszone).
      CSS (w `orb.css`, obok `.orb-brain`): `.orb-skills` jak `.orb-brain` (`z-index: 1`, `pointer-events: none`);
      `.orb-skills__dot` 7 px, `border-radius: 50%`, `background: #D97757`, `box-shadow: 0 0 6px #D97757`,
      `pointer-events: auto`, `transform` przez zmienną; `.is-active` skala 1,4; `.has-active .orb-skills__dot:not(.is-active)` `opacity: .35`;
      okrąg `stroke: #D97757; stroke-opacity: .35; fill: none`; podpis wersalikami, `#D97757`, 11 px.
- [ ] **Step 4:** test → PASS; commit `feat(map): pierścień kropek skilli wokół mózgu (2D)`.

### Task 6: podpięcie w `KnowledgeMap`

**Files:** Modify `src/features/map/orb/KnowledgeMap.tsx` (obok `<BrainOverlay>`).

- [ ] **Step 1:** przed `<BrainOverlay>` (ikona mózgu nad kropkami):

```tsx
<SkillRing2d
  scene={liveScene}
  groups={orb.skills}
  activeGroup={panel?.kind === "skillGroup" ? panel.id : null}
  onHover={hoverSkillGroup}
  onPreview={previewSkill}
/>
```

`hoverSkillGroup = useCallback((id: string | null) => dispatchFocus({ type: "hover", target: id ? { kind: "hex", id, ring: "skills" } : null }), [dispatchFocus])`.

- [ ] **Step 2:** `npx tsc --noEmit`, `npx vitest run tests/unit/features/map`, `npm run lint` → czysto; commit `feat(map): pierścień skilli na mapie 2D`.

### Task 7: e2e

**Files:** Modify `tests/e2e/map-orb.spec.ts` (nowy test po teście mózgu).

- [ ] **Step 1:**

```ts
test("pierścień skilli wokół mózgu w 2D", async ({ page }) => {
  await openOrb(page, 1000, "&mapBrain=1");
  const dots = page.locator(".orb-skills__dot");
  await expect(dots.first()).toBeHidden();
  await page.getByRole("button", { name: "2D Map" }).click();
  await expect(dots.first()).toBeVisible({ timeout: 5000 });
  await dots.first().hover();
  await expect(page.locator(".orb-skills__tip")).toBeVisible();
  await page.waitForTimeout(600);
  await page.locator(".orb").screenshot({ path: `${SHOTS}/08b-skills-ring.png` });
});
```

- [ ] **Step 2:** `npx playwright test tests/e2e/map-orb.spec.ts -g "pierścień skilli"` → PASS; commit `test(e2e): pierścień skilli w 2D`.

Na koniec: `/verify` (tsc, vitest, lint) i ręczny przegląd na 3100 według specu.
