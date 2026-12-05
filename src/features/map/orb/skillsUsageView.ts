import { hierarchy, pack } from "d3-hierarchy";
import type { SkillUsageDto } from "@/contexts/bc_map/schemas";

/** Miara lewego przełącznika: liczba użyć, tokeny na tydzień, średnie tokeny na jedno użycie. */
export type Measure = "uses" | "perWeek" | "perRun";

export function measureValue(item: SkillUsageDto, m: Measure): number {
  if (m === "uses") return item.uses;
  return m === "perWeek" ? item.tokensPerWeek : item.tokensPerRun;
}

/** Malejąco po mierze, przy remisie alfabetycznie; `onlyUsed` ukrywa skille bez użyć w oknie. */
export function rankSkills(items: SkillUsageDto[], m: Measure, onlyUsed: boolean): SkillUsageDto[] {
  return items
    .filter((i) => !onlyUsed || i.uses > 0)
    .sort((a, b) => measureValue(b, m) - measureValue(a, m) || a.name.localeCompare(b.name));
}

export type Circle = { item: SkillUsageDto; x: number; y: number; r: number };

/** Skala promieni kół (największe koło ma 0,68 rozmiaru z układu pack; decyzja użytkownika). */
export const CIRCLE_SCALE = 0.68;

/** Liczba skilli, od której rozstaw środków jest pełny (poniżej koła zbliżają się do siebie). */
const FULL_SPREAD_COUNT = 30;

/** Mnożnik rozstawu środków: 1 dla pełnej listy, malejący do CIRCLE_SCALE (nie niżej: koła nie mogą się nakładać). */
function spreadFactor(count: number): number {
  const k = CIRCLE_SCALE + (1 - CIRCLE_SCALE) * Math.sqrt(count / FULL_SPREAD_COUNT);
  return Math.max(CIRCLE_SCALE, Math.min(1, k));
}

/** Miara 0 dostaje pole równe 2% największej, żeby koło dało się zobaczyć. */
const MIN_SHARE = 0.02;

/** Koła (pole ∝ miara) upakowane w obszarze `size`; `d3.pack` jak w `layouts/pack2d.ts`. */
export function packCircles(
  items: SkillUsageDto[],
  m: Measure,
  size: { w: number; h: number }
): Circle[] {
  if (items.length === 0) return [];
  const max = Math.max(...items.map((i) => measureValue(i, m)));
  const floor = max > 0 ? max * MIN_SHARE : 1;
  type Datum = { item?: SkillUsageDto };
  const tree = hierarchy<Datum & { children?: Datum[] }>({
    children: items.map((item) => ({ item })),
  }).sum((d) => (d.item ? Math.max(measureValue(d.item, m), floor) : 0));
  const root = pack<Datum>().size([size.w, size.h]).padding(2)(tree);
  // Promienie maleją o CIRCLE_SCALE, a środki zbliżają się do środka obszaru tym mocniej, im mniej skilli.
  const k = spreadFactor(items.length);
  return (root.children ?? []).map((n) => ({
    item: n.data.item as SkillUsageDto,
    x: size.w / 2 + (n.x - size.w / 2) * k,
    y: size.h / 2 + (n.y - size.h / 2) * k,
    r: n.r * CIRCLE_SCALE,
  }));
}

/** Napis w kole: czcionka rośnie z kołem (7–11), długa nazwa jest skracana „…” do szerokości koła; zbyt małe koło bez napisu. */
export function circleLabel(name: string, r: number): { text: string; size: number } | null {
  if (r < 16) return null;
  const size = Math.max(7, Math.min(11, r / 4));
  const max = Math.floor((r * 2 * 0.9) / (size * 0.56));
  if (name.length <= max) return { text: name, size };
  return { text: `${name.slice(0, Math.max(1, max - 1))}…`, size };
}

/** 1 500 → „1,5k”, 2 400 000 → „2,4M”, 3,1 mld → „3,1B”. */
export function formatTokens(n: number): string {
  const short = (v: number, unit: string) =>
    `${(Math.round(v * 10) / 10).toString().replace(".", ",")}${unit}`;
  if (n >= 1e9) return short(n / 1e9, "B");
  if (n >= 1e6) return short(n / 1e6, "M");
  if (n >= 1e3) return short(n / 1e3, "k");
  return String(n);
}
