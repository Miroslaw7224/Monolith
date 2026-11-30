# Mapa: pierścień Skille Implementation Plan

> **For agentic workers:** Implement this plan task-by-task with the `subagent-driven-development` or `executing-plans` skill. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pierścień Skille nowej mapy pokazuje kategorie skilli z Arsenału jako heksy oraz łuki kategoria ↔ projekt z pola `deployed`.

**Architecture:** `bc_map/services` pobiera skille przez `bc_arsenal/services.listArsenal()`, mapuje je na własny typ
`SkillSource` i czystą funkcją `buildSkillGroups` składa grupy kategorii z wagami projektów. DTO dostaje pole `skills`
(opcjonalne w schemacie, żeby stare fixtury zostały poprawne). UI: heksy na istniejącym pierścieniu `skills`, łuki z
jasnością wg wagi (kolor × jasność, blending addytywny), panel `skillGroup`.

**Tech Stack:** Next.js 14, TypeScript, zod, three.js, Vitest + Testing Library.

Spec: `docs/superpowers/specs/2026-11-30-mapa-skille-design.md`. Testy i sprawdzenia uruchamia pomocnik `cursor`
(`scripts/ask-helper.sh --tier light cursor "..."`), wynik: „przeszło” albo `plik:linia + przyczyna`.

---

## Mapa plików

| Plik                                       | Zmiana                                                                                                                                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contexts/bc_map/models.ts`                | `SkillSource`, `MapSkill`, `MapSkillGroup`, `OTHER_SKILL_CATEGORY`, `skillGroupId`, `MapGraph.skills`                                                                              |
| `contexts/bc_map/services.ts`              | `buildSkillGroups`, `composeGraph(…, skills)`, `skillSources()`, `getGraph`                                                                                                        |
| `contexts/bc_map/schemas.ts`               | `MapSkillDtoSchema`, `MapSkillGroupDtoSchema`, `skills` w DTO i maperze                                                                                                            |
| `src/features/map/orb/skillArcs.ts` (nowy) | czyste funkcje: łuki kategorii, kategorie projektu, jasność                                                                                                                        |
| `src/features/map/orb/model.ts`            | `OrbGraph.skills`                                                                                                                                                                  |
| `src/features/map/orb/scene/rings.ts`      | `RingsInput.skills`                                                                                                                                                                |
| `src/features/map/orb/scene/OrbScene.ts`   | `setFocusHex(id, ring)`, łuki skilli                                                                                                                                               |
| `src/features/map/orb/KnowledgeMap.tsx`    | hover/klik heksu `skills`, etykieta pierścienia                                                                                                                                    |
| `src/features/map/orb/NotePanel.tsx`       | panel `skillGroup`, lista kategorii                                                                                                                                                |
| `src/features/map/orb/mockGraph.ts`        | przykładowe `skills`                                                                                                                                                               |
| `src/i18n/locales/{pl,en}/map.ts`          | nowe klucze, usunięcie nieużywanych                                                                                                                                                |
| testy                                      | `tests/unit/contexts/bc_map/skills.test.ts` (nowy), `skills-error.test.ts` (nowy), `schemas.test.ts`, `tests/unit/features/map/orb/skillArcs.test.ts` (nowy), `NotePanel.test.tsx` |

---

### Task 1: Model i `buildSkillGroups`

**Files:**

- Modify: `contexts/bc_map/models.ts`
- Modify: `contexts/bc_map/services.ts`
- Test: `tests/unit/contexts/bc_map/skills.test.ts`

- [ ] **Step 1: Test (czerwony)**

```ts
// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildSkillGroups } from "@/contexts/bc_map/services";
import type { SkillSource } from "@/contexts/bc_map/models";

const S = (slug: string, category: string | undefined, projects: string[]): SkillSource => ({
  slug,
  name: slug.toUpperCase(),
  summary: `o ${slug}`,
  ...(category !== undefined ? { category } : {}),
  deployed: projects.map((project) => ({ project })),
});
const KNOWN = new Set(["monolith", "tester-ai", "nexus"]);

describe("buildSkillGroups", () => {
  it("grupuje po kategorii, liczy wagi projektów, bez kategorii → inne", () => {
    const r = buildSkillGroups(
      [
        S("a", "testy", ["monolith"]),
        S("b", "testy", ["monolith", "tester-ai"]),
        S("c", undefined, ["nexus"]),
      ],
      KNOWN
    );
    expect(r.warnings).toEqual([]);
    expect(r.groups.map((g) => g.id)).toEqual(["skill:testy", "skill:inne"]);
    expect(r.groups[0]).toEqual({
      id: "skill:testy",
      label: "testy",
      skills: [
        { slug: "a", name: "A", summary: "o a", projects: ["monolith"] },
        { slug: "b", name: "B", summary: "o b", projects: ["monolith", "tester-ai"] },
      ],
      projects: [
        { id: "monolith", weight: 2 },
        { id: "tester-ai", weight: 1 },
      ],
    });
    expect(r.groups[1].projects).toEqual([{ id: "nexus", weight: 1 }]);
  });

  it("nieznany projekt: bez krawędzi, jedno ostrzeżenie na projekt", () => {
    const r = buildSkillGroups([S("d", "git", ["ghost"]), S("e", "git", ["ghost"])], KNOWN);
    expect(r.groups[0].projects).toEqual([]);
    expect(r.groups[0].skills[0].projects).toEqual([]);
    expect(r.warnings).toEqual(["Mapa: skille wdrożone w nieznanym projekcie „ghost” (pominięte)"]);
  });

  it("dwa wpisy deployed w tym samym projekcie liczą się raz", () => {
    const r = buildSkillGroups([S("a", "git", ["nexus", "nexus"])], KNOWN);
    expect(r.groups[0].projects).toEqual([{ id: "nexus", weight: 1 }]);
    expect(r.groups[0].skills[0].projects).toEqual(["nexus"]);
  });

  it("kolejność: liczba malejąco, remis po id, inne na końcu", () => {
    const r = buildSkillGroups(
      [
        S("x1", undefined, []),
        S("x2", undefined, []),
        S("x3", undefined, []),
        S("g1", "git", []),
        S("r1", "review", []),
        S("r2", "review", []),
        S("w1", "wiedza", []),
      ],
      KNOWN
    );
    expect(r.groups.map((g) => g.id)).toEqual([
      "skill:review",
      "skill:git",
      "skill:wiedza",
      "skill:inne",
    ]);
  });
});
```

- [ ] **Step 2:** cursor: `npx vitest run tests/unit/contexts/bc_map/skills.test.ts` → FAIL (`buildSkillGroups` nie istnieje).

- [ ] **Step 3: Implementacja**

`contexts/bc_map/models.ts`, po `MapTool`:

```ts
/** Skill z Arsenału w zakresie potrzebnym Mapie (mapowany w `services`, bo cudzego `models` importować nie wolno). */
export type SkillSource = {
  slug: string;
  name: string;
  summary: string;
  category?: string;
  deployed: { project: string }[];
};

export type MapSkill = { slug: string; name: string; summary: string; projects: string[] };

/** Heks pierścienia Skille (S1): kategoria skilli. `projects` = waga = liczba skilli kategorii w projekcie. */
export type MapSkillGroup = {
  id: string;
  label: string;
  skills: MapSkill[];
  projects: { id: string; weight: number }[];
};
```

W `MapGraph` dodaj `skills: MapSkillGroup[];` (po `tools`). Na końcu pliku:

```ts
export const OTHER_SKILL_CATEGORY = "inne";
export const skillGroupId = (category: string): string => `skill:${category}`;
```

`contexts/bc_map/services.ts`: dopisz do importu z `./models` `OTHER_SKILL_CATEGORY`, `skillGroupId`, `type MapSkill`,
`type MapSkillGroup`, `type SkillSource`; nowa funkcja (np. przed `composeGraph`):

```ts
/** S1, S3, S7: grupy kategorii skilli z wagami projektów; wdrożenia spoza rejestru pomijane z ostrzeżeniem. */
export function buildSkillGroups(
  skills: SkillSource[],
  known: Set<string>
): { groups: MapSkillGroup[]; warnings: string[] } {
  const unknown = new Set<string>();
  const byCategory = new Map<string, MapSkill[]>();
  for (const s of skills) {
    const projects = [...new Set(s.deployed.map((d) => d.project))]
      .filter((id) => {
        if (known.has(id)) return true;
        unknown.add(id);
        return false;
      })
      .sort(cmp);
    const category = s.category ?? OTHER_SKILL_CATEGORY;
    const list = byCategory.get(category) ?? [];
    list.push({ slug: s.slug, name: s.name, summary: s.summary, projects });
    byCategory.set(category, list);
  }
  const groups = [...byCategory]
    .map(([category, list]): MapSkillGroup => {
      list.sort((a, b) => cmp(a.name, b.name) || cmp(a.slug, b.slug));
      const weights = new Map<string, number>();
      for (const skill of list)
        for (const id of skill.projects) weights.set(id, (weights.get(id) ?? 0) + 1);
      const projects = [...weights]
        .map(([id, weight]) => ({ id, weight }))
        .sort((a, b) => b.weight - a.weight || cmp(a.id, b.id));
      return { id: skillGroupId(category), label: category, skills: list, projects };
    })
    .sort((a, b) => {
      if (a.label === OTHER_SKILL_CATEGORY) return 1;
      if (b.label === OTHER_SKILL_CATEGORY) return -1;
      return b.skills.length - a.skills.length || cmp(a.id, b.id);
    });
  const warnings = [...unknown]
    .sort(cmp)
    .map((id) => `Mapa: skille wdrożone w nieznanym projekcie „${id}” (pominięte)`);
  return { groups, warnings };
}
```

`composeGraph` zwraca na razie `skills: []` (żeby typ `MapGraph` się zgadzał); pełne podpięcie w Task 2.

- [ ] **Step 4:** cursor: ten sam test → PASS.
- [ ] **Step 5: Commit** `feat(mapa): grupy kategorii skilli z wagami projektów`.

---

### Task 2: `composeGraph` i `getGraph`

**Files:**

- Modify: `contexts/bc_map/services.ts` (`buildClusters`, `composeGraph`, `getGraph`)
- Test: `tests/unit/contexts/bc_map/skills.test.ts`, `tests/unit/contexts/bc_map/skills-error.test.ts` (nowy)

- [ ] **Step 1: Testy (czerwone)**

Do `skills.test.ts` (import `composeGraph` i typów `MapSources`, `ProjectRef`):

```ts
const P = (id: string): ProjectRef => ({
  id,
  name: id,
  localPath: `/tmp/${id}`,
  owner: "personal",
});
const EMPTY: MapSources = { sharedSections: [], notes: [], warnings: [] };

describe("composeGraph ze skillami", () => {
  it("klaster Skille ma size = liczba skilli i brak soon; reszta grafu bez zmian", () => {
    const projects = [P("monolith"), P("nexus")];
    const skills = [S("a", "testy", ["monolith"]), S("b", "git", []), S("c", undefined, ["nexus"])];
    const without = composeGraph(projects, EMPTY);
    const g = composeGraph(projects, EMPTY, [], skills);
    expect(g.clusters.find((c) => c.id === "skille")).toEqual({
      id: "skille",
      label: "Skille",
      group: "skills",
      size: 3,
    });
    expect(g.skills.map((x) => x.id)).toEqual(["skill:git", "skill:testy", "skill:inne"]);
    expect(g.edges).toEqual(without.edges);
    expect(g.clusterEdges).toEqual(without.clusterEdges);
    expect(g.tiles).toEqual(without.tiles);
  });

  it("ostrzeżenia z grup trafiają do warnings", () => {
    const g = composeGraph([P("nexus")], EMPTY, [], [S("a", "git", ["ghost"])]);
    expect(g.warnings).toContain("Mapa: skille wdrożone w nieznanym projekcie „ghost” (pominięte)");
  });
});
```

Nowy `tests/unit/contexts/bc_map/skills-error.test.ts` (wzór: `orb-tools-error.test.ts`):

```ts
// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { boundaryRegistry, REGISTRY_PATH } from "../../helpers/boundaryRegistry";
import { setupTempVault } from "../../helpers/tempVault";

vi.mock("@/contexts/bc_arsenal/services", () => ({
  listArsenal: vi.fn(() => {
    throw new Error("zepsuty Arsenał");
  }),
}));

import { getGraph } from "@/contexts/bc_map/services";

describe("getGraph: błąd odczytu skilli", () => {
  const vault = setupTempVault();

  it("graf działa dalej, skills puste, ostrzeżenie", async () => {
    vault.write(REGISTRY_PATH, boundaryRegistry("/tmp/alfa", "/tmp/beta"));
    const g = await getGraph();
    expect(g.skills).toEqual([]);
    expect(g.clusters.length).toBeGreaterThan(0);
    expect(g.warnings).toContain("Mapa: nie udało się odczytać skilli (pierścień Skille pusty)");
  });
});
```

- [ ] **Step 2:** cursor: `npx vitest run tests/unit/contexts/bc_map/skills.test.ts tests/unit/contexts/bc_map/skills-error.test.ts` → FAIL.

- [ ] **Step 3: Implementacja** (`services.ts`)

`buildClusters`: placeholder bez `soon`:

```ts
    { id: SKILLS_CLUSTER_ID, label: "Skille", group: "skills", size: 0 },
```

`composeGraph(projects, sources, tools: MapTool[] = [], skills: SkillSource[] = [])`: po wyliczeniu `known` i
`clusters`:

```ts
const skillGroups = buildSkillGroups(skills, known);
warnings.push(...skillGroups.warnings);
```

przy zwrocie `clusters: clusters.map((c) => (c.id === SKILLS_CLUSTER_ID ? { ...c, size: skills.length } : c))`
i `skills: skillGroups.groups`.

Import: `import { listArsenal } from "@/contexts/bc_arsenal/services";`. Nowa funkcja i `getGraph`:

```ts
/** S2, S8: skille z Arsenału jako `SkillSource`; błąd odczytu → pusty pierścień z ostrzeżeniem. */
function skillSources(): { skills: SkillSource[]; warnings: string[] } {
  try {
    const skills = listArsenal().entries.flatMap((e): SkillSource[] =>
      e.kind === "skill"
        ? [
            {
              slug: e.slug,
              name: e.name,
              summary: e.summary,
              ...(e.category !== undefined ? { category: e.category } : {}),
              deployed: e.deployed.map((d) => ({ project: d.project })),
            },
          ]
        : []
    );
    return { skills, warnings: [] };
  } catch {
    return {
      skills: [],
      warnings: ["Mapa: nie udało się odczytać skilli (pierścień Skille pusty)"],
    };
  }
}

export async function getGraph(): Promise<MapGraph> {
  const { refs, warnings } = projectRefs();
  const tools = await favoriteTools();
  const skills = skillSources();
  const graph = composeGraph(refs, readMapSources(), tools.tools, skills.skills);
  return {
    ...graph,
    warnings: [...warnings, ...tools.warnings, ...skills.warnings, ...graph.warnings],
  };
}
```

- [ ] **Step 4:** cursor: oba testy + cały `tests/unit/contexts/bc_map/` i `tests/unit/architecture.static.test.ts` → PASS.
      Jeśli test `orb-services`/`router` porównuje `warnings` dosłownie i `listArsenal` w pustym temp vaulcie rzuca,
      napraw kodem (np. sprawdź, co rzuca) i zgłoś; testów nie osłabiaj.
- [ ] **Step 5: Commit** `feat(mapa): skille z Arsenału w grafie mapy`.

---

### Task 3: DTO

**Files:**

- Modify: `contexts/bc_map/schemas.ts`
- Test: `tests/unit/contexts/bc_map/schemas.test.ts`

- [ ] **Step 1: Test (czerwony)**, w `schemas.test.ts` (import `toMapGraphDto`, `MapGraphDtoSchema`, `composeGraph`):

```ts
describe("DTO skilli", () => {
  it("niesie grupy bez body/templates/description i przechodzi schemat", () => {
    const g = composeGraph(
      [{ id: "nexus", name: "NEXUS", localPath: "/tmp/n", owner: "personal" }],
      { sharedSections: [], notes: [], warnings: [] },
      [],
      [{ slug: "a", name: "A", summary: "s", category: "git", deployed: [{ project: "nexus" }] }]
    );
    const dto = toMapGraphDto(g);
    expect(dto.skills).toEqual([
      {
        id: "skill:git",
        label: "git",
        skills: [{ slug: "a", name: "A", summary: "s", projects: ["nexus"] }],
        projects: [{ id: "nexus", weight: 1 }],
      },
    ]);
    expect(MapGraphDtoSchema.parse(dto).skills).toEqual(dto.skills);
  });
});
```

- [ ] **Step 2:** cursor → FAIL.
- [ ] **Step 3: Implementacja**

```ts
export const MapSkillDtoSchema = z.object({
  slug: z.string(),
  name: z.string(),
  summary: z.string(),
  projects: z.array(z.string()),
});

export const MapSkillGroupDtoSchema = z.object({
  id: z.string(),
  label: z.string(),
  skills: z.array(MapSkillDtoSchema),
  projects: z.array(z.object({ id: z.string(), weight: z.number().int().positive() })),
});
```

W `MapGraphDtoSchema`: `skills: z.array(MapSkillGroupDtoSchema).optional(),` (opcjonalne: stare fixtury i mock).
Typy: `export type MapSkillGroupDto = z.infer<typeof MapSkillGroupDtoSchema>;`. W `toMapGraphDto` (jawne kopiowanie pól):

```ts
    skills: graph.skills.map((g) => ({
      id: g.id,
      label: g.label,
      skills: g.skills.map((s) => ({ slug: s.slug, name: s.name, summary: s.summary, projects: [...s.projects] })),
      projects: g.projects.map((p) => ({ id: p.id, weight: p.weight })),
    })),
```

- [ ] **Step 4:** cursor: `npx vitest run tests/unit/contexts/bc_map/` + `npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** `feat(mapa): DTO grup skilli`.

---

### Task 4: UI, model i czyste funkcje łuków

**Files:**

- Modify: `src/features/map/orb/model.ts`
- Create: `src/features/map/orb/skillArcs.ts`
- Test: `tests/unit/features/map/orb/skillArcs.test.ts`, `tests/unit/features/map/orb/model.test.ts`

- [ ] **Step 1: Testy (czerwone)**

`skillArcs.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { arcBrightness, groupArcs, projectSkillArcs } from "@/src/features/map/orb/skillArcs";
import type { MapSkillGroupDto } from "@/contexts/bc_map/schemas";

const G = (id: string, projects: [string, number][]): MapSkillGroupDto => ({
  id,
  label: id,
  skills: [],
  projects: projects.map(([pid, weight]) => ({ id: pid, weight })),
});
const groups = [
  G("skill:testy", [
    ["monolith", 4],
    ["nexus", 1],
  ]),
  G("skill:git", [["nexus", 2]]),
];

describe("skillArcs", () => {
  it("jasność 0,45 + 0,55·w/max", () => {
    expect(arcBrightness(4, 4)).toBeCloseTo(1);
    expect(arcBrightness(2, 4)).toBeCloseTo(0.725);
    expect(arcBrightness(0, 0)).toBeCloseTo(1);
  });
  it("łuki kategorii do projektów z jasnością względem max w grupie", () => {
    expect(groupArcs(groups, "skill:testy")).toEqual([
      { id: "monolith", brightness: 1 },
      { id: "nexus", brightness: expect.closeTo(0.5875, 5) },
    ]);
    expect(groupArcs(groups, "brak")).toEqual([]);
  });
  it("kategorie projektu z jasnością względem max w projekcie", () => {
    expect(projectSkillArcs(groups, "nexus")).toEqual([
      { id: "skill:testy", brightness: expect.closeTo(0.725, 5) },
      { id: "skill:git", brightness: 1 },
    ]);
    expect(projectSkillArcs(groups, "ghost")).toEqual([]);
  });
});
```

`model.test.ts`: nowy przypadek: `toOrbGraph({ ...dto, skills: [G] }).skills` równe wejściu; bez pola → `[]`.

- [ ] **Step 2:** cursor → FAIL.
- [ ] **Step 3: Implementacja**

`skillArcs.ts`:

```ts
import type { MapSkillGroupDto } from "@/contexts/bc_map/schemas";

export type SkillArc = { id: string; brightness: number };

/** S4: linie WebGL mają stałą grubość, więc waga = jasność łuku. */
export function arcBrightness(weight: number, max: number): number {
  return max <= 0 ? 1 : 0.45 + (0.55 * weight) / max;
}

/** Hover heksu kategorii: łuki do heksów projektów. */
export function groupArcs(groups: MapSkillGroupDto[], groupId: string): SkillArc[] {
  const g = groups.find((x) => x.id === groupId);
  if (!g) return [];
  const max = Math.max(0, ...g.projects.map((p) => p.weight));
  return g.projects.map((p) => ({ id: p.id, brightness: arcBrightness(p.weight, max) }));
}

/** Hover heksu projektu: łuki do heksów kategorii, w których projekt występuje. */
export function projectSkillArcs(groups: MapSkillGroupDto[], projectId: string): SkillArc[] {
  const hits = groups.flatMap((g) => {
    const p = g.projects.find((x) => x.id === projectId);
    return p ? [{ id: g.id, weight: p.weight }] : [];
  });
  const max = Math.max(0, ...hits.map((h) => h.weight));
  return hits.map((h) => ({ id: h.id, brightness: arcBrightness(h.weight, max) }));
}
```

`model.ts`: `OrbGraph` dostaje `skills: MapSkillGroupDto[];` (import typu ze `schemas`), w `toOrbGraph` zwrot
`skills: dto.skills ?? []`.

- [ ] **Step 4:** cursor → PASS.
- [ ] **Step 5: Commit** `feat(mapa): łuki skilli w modelu nowej mapy`.

---

### Task 5: Scena: heksy i łuki

**Files:**

- Modify: `src/features/map/orb/scene/rings.ts`, `src/features/map/orb/scene/OrbScene.ts`,
  `src/features/map/orb/KnowledgeMap.tsx`

Brak testów jednostkowych WebGL; sprawdzenie `tsc` + ręcznie w Task 7.

- [ ] **Step 1: `rings.ts`**: w `RingsInput` dodaj `skills: RingItem[];`, w konstruktorze `skills: input.skills`
      (zamiast `[]`). Komentarz `RingItem`: „projekt, kategoria skilli albo narzędzie”.
- [ ] **Step 2: `OrbScene.ts`**:
  - pole `private focusRing: RingKind = "projects";` (import `RingKind` z `../picking`);
  - `setFocusHex(id: string | null, ring: RingKind = "projects")`: ustawia `focusHex`, `focusRing`, `focus = null`,
    `this.rings.setHighlight(id)`;
  - stała `const SKILL_ARC = new THREE.Color("#9aa3c7");` obok `PROJECT_ARC`;
  - w `updateArcs`, gałąź `focusHex !== null`:

```ts
    } else if (this.focusHex !== null) {
      const id = this.focusHex;
      const hex = this.rings.worldPosition(id, this.focusRing);
      if (hex) {
        from = hex.clone();
        if (this.focusRing === "skills") {
          for (const a of groupArcs(this.graph.skills, id)) {
            const to = this.rings.worldPosition(a.id, "projects");
            if (to) targets.push({ pos: to.clone(), color: PROJECT_ARC.clone().multiplyScalar(a.brightness) });
          }
        } else if (this.focusRing === "projects") {
          this.graph.nodeProjects.forEach((ps, i) => {
            if (!ps.includes(id)) return;
            const c = this.graph.clusters[this.graph.clusterOf[i]];
            targets.push({
              pos: this.points.positionOf(i, new THREE.Vector3()),
              color: new THREE.Color(c?.color ?? "#ffffff"),
            });
          });
          for (const a of projectSkillArcs(this.graph.skills, id)) {
            const to = this.rings.worldPosition(a.id, "skills");
            if (to) targets.push({ pos: to.clone(), color: SKILL_ARC.clone().multiplyScalar(a.brightness) });
          }
        }
      }
    }
```

(import `groupArcs`, `projectSkillArcs` z `../skillArcs`). Blending jest addytywny, więc ciemniejszy kolor = słabszy łuk.

- [ ] **Step 3: `KnowledgeMap.tsx`**:
  - `rings.skills: orb.skills.map((g) => ({ id: g.id, label: g.label }))`, `skillsLabel: t("map:orbSkills")`;
  - `handlePick`: gałąź `hit.kind === "hex" && hit.ring === "skills"` → `setPanel({ kind: "skillGroup", id: hit.id })`
    i `sceneRef.current?.setFocusHex(hit.id, "skills")`;
  - `scene.onHover`: `else if (hit?.kind === "hex" && (hit.ring === "projects" || hit.ring === "skills")) scene.setFocusHex(hit.id, hit.ring);`;
  - nowy prop dla `NotePanel`: `onSelectSkillGroup={(id) => { setPanel({ kind: "skillGroup", id }); sceneRef.current?.setFocusHex(id, "skills"); }}`.
- [ ] **Step 4:** cursor: `npx tsc --noEmit` → przeszło (wymaga Task 6 dla `PanelTarget`; jeśli robisz po kolei, zrób Task 6 Step 3 przed tym sprawdzeniem).
- [ ] **Step 5: Commit** `feat(mapa): heksy kategorii skilli i łuki do projektów`.

---

### Task 6: Panel i i18n

**Files:**

- Modify: `src/features/map/orb/NotePanel.tsx`, `src/i18n/locales/pl/map.ts`, `src/i18n/locales/en/map.ts`
- Test: `tests/unit/features/map/orb/NotePanel.test.tsx`

- [ ] **Step 1: Testy (czerwone)** w `NotePanel.test.tsx` (fixtura `dto` z polem `skills`):

```ts
const skillsDto: MapGraphDto = {
  ...dto,
  skills: [
    {
      id: "skill:testy",
      label: "testy",
      skills: [
        { slug: "tdd", name: "TDD", summary: "Najpierw test", projects: ["nexus", "ghost"] },
        { slug: "e2e", name: "E2E", summary: "Playwright", projects: [] },
      ],
      projects: [{ id: "nexus", weight: 1 }],
    },
  ],
};

it("panel kategorii skilli: tytuł, liczba, skille, chip znanego projektu", () => {
  render(<NotePanel {...props} graph={toOrbGraph(skillsDto)} target={{ kind: "skillGroup", id: "skill:testy" }} />);
  expect(screen.getByRole("heading", { name: "testy" })).toBeInTheDocument();
  expect(screen.getByText("2 skilli")).toBeInTheDocument();
  expect(screen.getByText("TDD")).toBeInTheDocument();
  expect(screen.getByText("Najpierw test")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "NEXUS" })).toBeInTheDocument();
  expect(screen.queryByText("ghost")).toBeNull();
});

it("zakładka Skille: lista kategorii, klik wybiera kategorię", async () => {
  const onSelectSkillGroup = vi.fn();
  render(
    <NotePanel {...props} graph={toOrbGraph(skillsDto)} target={{ kind: "skills" }} onSelectSkillGroup={onSelectSkillGroup} />
  );
  await userEvent.click(screen.getByRole("button", { name: "testy (2)" }));
  expect(onSelectSkillGroup).toHaveBeenCalledWith("skill:testy");
});
```

(`props` = istniejące wspólne propsy z pliku testu; dopisz do nich `onSelectSkillGroup: vi.fn()`.)

- [ ] **Step 2:** cursor → FAIL.
- [ ] **Step 3: Implementacja**
  - `PanelTarget` += `| { kind: "skillGroup"; id: string }`; `NotePanelProps` += `onSelectSkillGroup: (id: string) => void;`.
  - Gałąź `skillGroup` (przed `projects`):

```tsx
  } else if (target.kind === "skillGroup") {
    const group = graph.skills.find((x) => x.id === target.id);
    const label = (pid: string) => graph.projects.find((x) => x.id === pid)?.label;
    body = group ? (
      <>
        <h2 className="orb-panel__title">{group.label}</h2>
        <p className="orb-panel__meta">{t("map:orbSkillsCount", { n: group.skills.length })}</p>
        <ul className="orb-panel__list">
          {group.skills.map((s) => (
            <li key={s.slug} className="orb-panel__file">
              <strong>{s.name}</strong>
              <p className="orb-panel__excerpt">{s.summary}</p>
              <ul className="orb-panel__list orb-panel__list--hex">
                {s.projects.flatMap((pid) => {
                  const l = label(pid);
                  return l
                    ? [
                        <li key={pid}>
                          <button type="button" className="orb-panel__hex" onClick={() => p.onSelectProject(pid)}>
                            {l}
                          </button>
                        </li>,
                      ]
                    : [];
                })}
              </ul>
            </li>
          ))}
        </ul>
      </>
    ) : null;
```

- Gałąź końcowa (`skills`): lista kategorii

```tsx
body = (
  <>
    <h2 className="orb-panel__title">{t("map:orbSkills")}</h2>
    <ul className="orb-panel__list" aria-label={t("map:orbSkillsListAria")}>
      {graph.skills.map((g) => (
        <li key={g.id}>
          <button
            type="button"
            className="orb-panel__link"
            onClick={() => p.onSelectSkillGroup(g.id)}
          >
            {`${g.label} (${g.skills.length})`}
          </button>
        </li>
      ))}
    </ul>
  </>
);
```

- i18n `pl/map.ts`: `orbSkillsCount: "{{n}} skilli"`, `orbSkillsListAria: "Kategorie skilli"`; `en/map.ts`:
  `orbSkillsCount: "{{n}} skills"`, `orbSkillsListAria: "Skill categories"`. Sprawdź składnię interpolacji w
  istniejących kluczach (np. `orbNoteType`) i użyj tej samej. Usuń `orbSkillsSoonText` (grep: nikt go nie używa).
  `orbSoon` zostaje (Timeline).
- Komentarz `NotePanel`: „notatka, projekt, narzędzie, kategoria skilli albo lista z zakładek”.
- [ ] **Step 4:** cursor: `npx vitest run tests/unit/features/map/` + `npx tsc --noEmit` → PASS.
- [ ] **Step 5: Commit** `feat(mapa): panel kategorii skilli`.

---

### Task 7: Mock, pełne sprawdzenie, przeglądarka

**Files:**

- Modify: `src/features/map/orb/mockGraph.ts`

- [ ] **Step 1:** W `makeMockGraph` dodaj `skills` (stałe, deterministyczne): 9 kategorii
      `["planowanie","review","testy","wykonanie","wiedza","meta","git","dokumenty","architektura"]`, kategoria `k` ma
      `k % 4 + 2` skilli `mock-<kat>-<j>` (nazwa `<Kat> <j>`, summary `"Skill przykładowy"`), wdrożone w projektach mocka
      o indeksie `(k + j) % liczbaProjektów`; `projects` grupy policz tak jak `buildSkillGroups` (waga = liczba skilli). Klaster
      `skille`: `size` = suma skilli, bez `soon`. Jeśli `mockGraph.test.ts` sprawdza kształt, dopisz asercję `skills.length === 9`.
- [ ] **Step 2:** `/verify` (cursor: `npx tsc --noEmit`, `npx vitest run`, `npm run lint`) → przeszło.
- [ ] **Step 3:** Ręcznie (`npm run dev`, karta Mapa): heksy kategorii na pierścieniu Skille w 3D i 2D, etykieta „Skille”
      bez „wkrótce”; hover kategorii → łuki do projektów (jaśniejszy = więcej skilli); hover projektu → łuki do notatek i
      kategorii; klik → panel; zakładka Skille → lista. Zrzut/ opis do PR.
- [ ] **Step 4: Commit** `feat(mapa): skille w mocku nowej mapy`.
- [ ] **Step 5:** Spec karty Mapa §7 pkt 1–2: dopisz „Rozstrzygnięte 2026-11-30: spec `2026-11-30-mapa-skille-design.md`”.
      Commit `docs(spec): mapa §7, skille rozstrzygnięte`.
