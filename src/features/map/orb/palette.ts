/** Paleta mapy (O9): jeden kolor na kategorię, ten sam w 3D, 2D, legendzie i panelu. */

/** Tło sceny: prawie czarne. */
export const BACKGROUND = "#07080c";

/** Kolory obecnych kategorii Wiedzy, AI-2030 i „inne” (neon na ciemnym tle). */
export const CATEGORY_COLORS: Record<string, string> = {
  "ai-tools": "#ff5a5f",
  "dev-tools": "#ff9f1c",
  testing: "#ffd23f",
  concepts: "#2ec4b6",
  "ai-security": "#ff3cac",
  databases: "#3a86ff",
  deployment: "#00e5ff",
  "llm-api": "#9b5de5",
  methodology: "#b8f35a",
  architecture: "#f15bb5",
  monitoring: "#4cc9f0",
  chain: "#ffb4a2",
  template: "#90be6d",
  "ai-2030": "#c77dff",
  inne: "#ffffff",
};

/** Kolory dla kategorii, których jeszcze nie ma w `CATEGORY_COLORS` (wybór po haszu nazwy). */
export const FALLBACK_COLORS: string[] = [
  "#ff7b54",
  "#06d6a0",
  "#ef476f",
  "#118ab2",
  "#ffc6ff",
  "#caffbf",
  "#fdffb6",
  "#a0c4ff",
];

/** FNV-1a (32 bity, bez znaku): stały hasz tekstu dla kolorów, mocka i jittera układów. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function colorOf(category: string): string {
  const key = category.toLowerCase();
  return CATEGORY_COLORS[key] ?? FALLBACK_COLORS[hashString(key) % FALLBACK_COLORS.length];
}

/** `#rrggbb` → składowe 0..1. */
export function rgb01(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
