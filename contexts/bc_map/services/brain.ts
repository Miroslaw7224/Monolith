import path from "node:path";
import { BRAIN_MAX_LEAVES, type BrainLink } from "../models";

/** `~`, `~/x` lub ścieżka bezwzględna → znormalizowana ścieżka bez końcowego `/`; inaczej `null`. */
export function expandHome(raw: string, home: string): string | null {
  const p = raw.trim();
  let abs: string;
  if (p === "~") abs = home;
  else if (p.startsWith("~/")) abs = path.posix.join(home, p.slice(2));
  else if (p.startsWith("/")) abs = p;
  else return null;
  const norm = path.posix.normalize(abs).replace(/\/+$/, "");
  return norm === "" ? null : norm;
}

export type BrainContext = {
  home: string;
  /** Projekty z rejestru; `nexus` wyznacza korzeń Vaulta `<local_path>/Vault`. */
  projects: { id: string; localPath: string }[];
  /** Id węzłów mapy: ścieżki Vault bez `.md` (np. `Knowledge/kodeks`). */
  noteIds: Set<string>;
  /** slug skilla → id heksu jego kategorii. */
  skillGroups: Map<string, string>;
};

const FENCE = /```[\s\S]*?```/g;
/** Fragment w pojedynczych backtickach albo cel linku markdown, w kolejności wystąpienia. */
const CANDIDATE = /`([^`\n]+)`|\[[^\]\n]*\]\(([^)\n]+)\)/g;
const URL_LIKE = /^[a-z][a-z0-9+.-]*:/i;
const FORBIDDEN = /[<>{}|]/;
const PATH_PREFIXES = ["~/", "./", "../", "/"];
const LEAF_EXT = /\.(md|mdc|sh|py|json|yaml|yml)$/i;

/** B4: fragment → kandydat do klasyfikacji albo `null`. Polecenie (ze spacją) daje tylko pierwszy token-ścieżkę. */
function candidateOf(raw: string): string | null {
  let s = raw.trim();
  if (s === "" || URL_LIKE.test(s) || s.startsWith("#")) return null;
  if (/\s/.test(s)) {
    const token = s.split(/\s+/)[0];
    const prefix = PATH_PREFIXES.find((p) => token.startsWith(p));
    if (prefix === undefined || !token.slice(prefix.length).includes("/")) return null;
    s = token;
  }
  return FORBIDDEN.test(s) ? null : s;
}

/** Najdłuższy `local_path` projektu, pod którym leży `abs` (na granicy `/`); remis: alfabetycznie po `id`. */
function projectByPath(abs: string, roots: { id: string; root: string }[]): string | null {
  let best: { id: string; root: string } | null = null;
  for (const r of roots) {
    if (abs !== r.root && !abs.startsWith(`${r.root}/`)) continue;
    if (
      best === null ||
      r.root.length > best.root.length ||
      (r.root.length === best.root.length && r.id < best.id)
    ) {
      best = r;
    }
  }
  return best?.id ?? null;
}

/**
 * B4–B6: linki globalnego `CLAUDE.md` do węzłów mapy. Reguły po kolei: notatka mapy, projekt (folder w Vault,
 * repo z rejestru albo samo id), skill, inny plik jako liść; reszta pominięta. Duplikaty raz, liści najwyżej
 * `BRAIN_MAX_LEAVES`.
 */
export function extractBrainLinks(text: string, ctx: BrainContext): BrainLink[] {
  const roots = ctx.projects.flatMap((p) => {
    const root = expandHome(p.localPath, ctx.home);
    return root === null ? [] : [{ id: p.id, root }];
  });
  const projectIds = new Set(ctx.projects.map((p) => p.id));
  const nexusRoot = roots.find((r) => r.id === "nexus")?.root;
  const vaultRoot = nexusRoot === undefined ? null : `${nexusRoot}/Vault`;

  const out: BrainLink[] = [];
  const seen = new Set<string>();
  let leaves = 0;
  const push = (key: string, link: BrainLink): void => {
    if (seen.has(key)) return;
    if (link.kind === "leaf") {
      if (leaves >= BRAIN_MAX_LEAVES) return;
      leaves += 1;
    }
    seen.add(key);
    out.push(link);
  };

  for (const m of text.replace(FENCE, "").matchAll(CANDIDATE)) {
    const s = candidateOf(m[1] ?? m[2] ?? "");
    if (s === null) continue;
    const link = classify(s);
    if (link === null) continue;
    const key =
      link.kind === "skill"
        ? `skill:${link.slug}`
        : link.kind === "leaf"
          ? `leaf:${link.label}`
          : `${link.kind}:${link.id}`;
    push(key, link);
  }
  return out;

  function classify(s: string): BrainLink | null {
    const abs = expandHome(s, ctx.home);
    let vaultRel: string | null = null;
    if (abs !== null && vaultRoot !== null && abs.startsWith(`${vaultRoot}/`)) {
      vaultRel = abs.slice(vaultRoot.length + 1);
    } else if (s.startsWith("Vault/")) {
      vaultRel = path.posix.normalize(s.slice("Vault/".length));
    }
    if (vaultRel !== null) vaultRel = vaultRel.replace(/\.md$/i, "");

    if (vaultRel !== null && ctx.noteIds.has(vaultRel)) return { kind: "note", id: vaultRel };
    if (vaultRel !== null) {
      const [area, id] = vaultRel.split("/");
      if (area === "Projects" && id !== undefined && projectIds.has(id)) {
        return { kind: "project", id };
      }
    } else if (abs !== null) {
      const id = projectByPath(abs, roots);
      if (id !== null) return { kind: "project", id };
    }
    if (projectIds.has(s)) return { kind: "project", id: s };
    const groupId = ctx.skillGroups.get(s.replace(/^\//, ""));
    if (groupId !== undefined) {
      return { kind: "skill", slug: s.replace(/^\//, ""), groupId };
    }
    if (s.includes("/") || LEAF_EXT.test(s)) {
      const label = s.replace(/\/+$/, "").split("/").pop() ?? s;
      return label === "" ? null : { kind: "leaf", label };
    }
    return null;
  }
}
