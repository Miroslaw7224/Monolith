import { readSkillEvents, type SkillLogResult } from "@/lib/claude-logs/skill-usage";
import { listTerminals, type TerminalsResult } from "@/lib/herdr/hc-ls";
import { parseFrontmatter, type Frontmatter } from "@/lib/nexus/frontmatter";
import { listVaultFilesRecursive, readVaultFile } from "@/lib/nexus/vault-fs";
import type { MapSources, RawNote } from "./models";

const TECH_STACK = "tech-stack-wspolny.md";
const USERS_LINE = /^\*\*Używają:\*\*(.*)$/;
const PROJECT_LINK = /\[\[Projects\/([^/|\]]+)/g;

/** Id projektów z każdej linii `**Używają:**` (jedna lista na sekcję); dopiski typu „(V2)” poza `]]` nie przeszkadzają. */
export function parseSharedSections(text: string): string[][] {
  const out: string[][] = [];
  for (const line of text.split("\n")) {
    const m = USERS_LINE.exec(line.trim());
    if (!m) continue;
    out.push([...m[1].matchAll(PROJECT_LINK)].map((x) => x[1]));
  }
  return out;
}

/** Niepuste teksty z pola `projects:` frontmatteru notatki (lista); wszystko inne daje []. */
export function parseNoteProjects(meta: Frontmatter): string[] {
  const value = meta.projects;
  if (!Array.isArray(value)) return [];
  return value
    .filter((x): x is string => typeof x === "string")
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

/** Cele wikilinków `[[cel|alias#kotwica]]` z treści (bez bloków kodu), z duplikatami i w kolejności. */
export function extractWikiLinks(text: string): string[] {
  const out: string[] = [];
  const clean = text.replace(/```[\s\S]*?```/g, "");
  for (const m of clean.matchAll(/\[\[([^\]]+)\]\]/g)) {
    const target = m[1].split("|")[0].split("#")[0].trim();
    if (target !== "") out.push(target);
  }
  return out;
}

/** Wszystkie kategorie notatki (małe litery, trim, bez pustych); lista albo tekst rozdzielony przecinkami. */
export function parseCategories(meta: Frontmatter): string[] {
  const value = meta.categories;
  const items = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  return items
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim().toLowerCase())
    .filter((x) => x !== "");
}

/** Pierwsza kategoria notatki (małe litery, trim); lista albo tekst rozdzielony przecinkami. */
export function primaryCategory(meta: Frontmatter): string | undefined {
  return parseCategories(meta)[0];
}

function noteType(meta: Frontmatter): string | undefined {
  const v = meta.type;
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

const AREAS = [
  { dir: "Knowledge", area: "knowledge" },
  { dir: "AI-2030", area: "ai2030" },
  { dir: "Projects", area: "project" },
] as const;

/** Pliki robocze projektu (bezpośrednio w `Projects/<id>/`), niepotrzebne w grafie. */
const PROJECT_WORK_FILES: readonly string[] = ["tasks.md", "devlog.md", "changelog.md"];

/** Czy plik (ścieżka względem obszaru podzielona na segmenty, z `.md`) należy do mapy. */
function isMapNoteFile(area: (typeof AREAS)[number]["area"], segments: string[]): boolean {
  const file = segments[segments.length - 1];
  if (file.startsWith("_") || segments.includes("attachments")) return false;
  if (area === "project" && segments.length < 3) return false;
  if (area === "project" && segments.length === 3 && PROJECT_WORK_FILES.includes(file)) {
    return false;
  }
  return true;
}

/** Ścieżki (bez `.md`) wszystkich notatek mapy; sam listing, bez czytania plików. Biała lista dla `/api/map/note`. */
export function listMapNotePaths(): Set<string> {
  const out = new Set<string>();
  for (const { dir, area } of AREAS) {
    for (const rel of listVaultFilesRecursive(dir)) {
      if (isMapNoteFile(area, rel.split("/"))) out.add(rel.replace(/\.md$/, ""));
    }
  }
  return out;
}

/** Treść notatki `id` (bez `.md`, bez frontmattera); `null`, gdy pliku nie ma. Woła się tylko z `id` z białej listy. */
export function readNoteBody(id: string): string | null {
  const read = readVaultFile(`${id}.md`);
  if (read === null) return null;
  return parseFrontmatter(read.text)?.body ?? read.text;
}

function noteTitle(meta: Frontmatter, fallback: string): string {
  for (const key of ["name", "title"]) {
    const v = meta[key];
    if (typeof v === "string" && v.trim() !== "") return v.trim();
  }
  return fallback;
}

/** Odczyt grafu z vaulta. Nieczytelny plik daje ostrzeżenie zamiast wyjątku. */
export function readMapSources(): MapSources {
  const warnings: string[] = [];

  let sharedSections: string[][] = [];
  const stack = readVaultFile(TECH_STACK);
  if (stack === null) {
    warnings.push(`Brak ${TECH_STACK}: bez krawędzi projekt–projekt`);
  } else {
    sharedSections = parseSharedSections(stack.text);
  }

  const notes: RawNote[] = [];
  for (const { dir, area } of AREAS) {
    for (const rel of listVaultFilesRecursive(dir)) {
      const segments = rel.split("/");
      const file = segments[segments.length - 1];
      if (!isMapNoteFile(area, segments)) continue;
      try {
        const read = readVaultFile(rel);
        if (read === null) continue;
        const parsed = parseFrontmatter(read.text);
        const meta = parsed?.meta ?? {};
        const path = rel.replace(/\.md$/, "");
        const body = parsed ? parsed.body : read.text;
        const type = noteType(meta);
        notes.push({
          path,
          area,
          ...(area === "project" ? { projectId: segments[1] } : {}),
          title: noteTitle(meta, file.replace(/\.md$/, "")),
          ...(area === "knowledge" ? { category: primaryCategory(meta) } : {}),
          categories: area === "knowledge" ? parseCategories(meta) : [],
          ...(type !== undefined ? { type } : {}),
          words: wordCount(body),
          projects: area === "knowledge" ? parseNoteProjects(meta) : [],
          links: extractWikiLinks(body),
        });
      } catch {
        warnings.push(`Nie można odczytać notatki ${rel}`);
      }
    }
  }
  notes.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  return { sharedSections, notes, warnings };
}

/** Terminale Herdr (`hc ls`); niedostępny Herdr to `{ available: false }`. */
export function readTerminals(): TerminalsResult {
  return listTerminals();
}

const DAY_MS = 86_400_000;

/** Zdarzenia użycia skilli z logów sesji z ostatnich `days` × 24 h (tylko odczyt, `lib/claude-logs`). */
export function loadSkillEvents(days: 7 | 30, now: number): Promise<SkillLogResult> {
  return readSkillEvents({ sinceMs: now - days * DAY_MS });
}
