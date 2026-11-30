// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  extractWikiLinks,
  listMapNotePaths,
  parseCategories,
  parseNoteProjects,
  parseSharedSections,
  primaryCategory,
  readMapSources,
  readNoteBody,
} from "@/contexts/bc_map/repositories";
import { setupTempVault } from "../../helpers/tempVault";

const TECH_STACK = `# Wspólny stack

## OpenAI API — integracja

**Używają:** [[Projects/english-agent/english-agent|English Agent]], [[Projects/gen-podsum-ai/gen-podsum-ai|Gen Podsum AI]] (V2), [[Projects/code-sensei/code-sensei|Code Sensei]]

| Co | Gdzie działa |
| -- | ------------ |
| x  | y            |

## Deploy

| Co | Gdzie |
| -- | ----- |
| x  | y     |

## Supabase — wzorce

**Używają:** [[Projects/english-agent/english-agent|English Agent]]
`;

describe("parseSharedSections", () => {
  it("wyciąga id z linków z dopiskami poza ]], pomija sekcje bez linii Używają", () => {
    expect(parseSharedSections(TECH_STACK)).toEqual([
      ["english-agent", "gen-podsum-ai", "code-sensei"],
      ["english-agent"],
    ]);
  });
});

describe("parseNoteProjects", () => {
  it("zwraca niepuste teksty, ignoruje puste listy i niepoprawne typy", () => {
    expect(parseNoteProjects({ projects: ["nexus", " monolith ", "", 5] })).toEqual([
      "nexus",
      "monolith",
    ]);
    expect(parseNoteProjects({ projects: [] })).toEqual([]);
    expect(parseNoteProjects({ projects: "nexus" })).toEqual([]);
    expect(parseNoteProjects({})).toEqual([]);
  });
});

describe("extractWikiLinks", () => {
  it("obcina alias i kotwicę, pomija puste cele i bloki kodu, zachowuje duplikaty", () => {
    const text = "[[a]] [[b|alias]] [[c#h]] [[d#h|x]] [[ ]]\n```\n[[w-kodzie]]\n```\n[[e]] [[a]]";
    expect(extractWikiLinks(text)).toEqual(["a", "b", "c", "d", "e", "a"]);
  });
});

describe("primaryCategory", () => {
  it("bierze pierwszą wartość listy, małe litery, trim", () => {
    expect(primaryCategory({ categories: [" Dev-Tools ", "ai"] })).toBe("dev-tools");
  });
  it("obsługuje tekst z przecinkami; brak i pusta lista dają undefined", () => {
    expect(primaryCategory({ categories: "AI, x" })).toBe("ai");
    expect(primaryCategory({ categories: [] })).toBeUndefined();
    expect(primaryCategory({})).toBeUndefined();
  });
});

describe("readMapSources", () => {
  const vault = setupTempVault();

  it("pomija pliki robocze projektu (tasks, devlog, changelog), zostawia resztę i podkatalogi", () => {
    vault.write("Projects/nexus/index.md", "i");
    vault.write("Projects/nexus/nexus.md", "n");
    vault.write("Projects/nexus/tasks.md", "- [[nexus/index|Info]]");
    vault.write("Projects/nexus/devlog.md", "d");
    vault.write("Projects/nexus/changelog.md", "c");
    vault.write("Projects/nexus/sub/tasks.md", "zostaje");
    expect(readMapSources().notes.map((n) => n.path)).toEqual([
      "Projects/nexus/index",
      "Projects/nexus/nexus",
      "Projects/nexus/sub/tasks",
    ]);
  });

  it("czyta notatki trzech obszarów; pomija _*, attachments/, Work/ i pliki bez katalogu projektu", () => {
    vault.write("tech-stack-wspolny.md", TECH_STACK);
    vault.write(
      "Knowledge/a.md",
      "---\nname: A\ncategories: [Dev-Tools, ai]\nprojects: [nexus, monolith]\n---\nZob. [[b]], [[Projects/nexus/nexus|NEXUS]] i [[b#kotwica]].\n```\n[[w-kodzie]]\n```\n"
    );
    vault.write("Knowledge/sub/b.md", "---\nname: B\nprojects: []\n---\n[[a]]");
    vault.write("Knowledge/sub/c.md", "bez frontmattera [[a]]");
    vault.write("Knowledge/_index.md", "idx");
    vault.write("Knowledge/sql/attachments/x.md", "att");
    vault.write("AI-2030/x.md", "x");
    vault.write("Projects/nexus/index.md", "i");
    vault.write("Projects/stray.md", "s");
    vault.write("Projects/Work/secret.md", "s");

    const sources = readMapSources();
    expect(sources.notes.map((n) => n.path)).toEqual([
      "AI-2030/x",
      "Knowledge/a",
      "Knowledge/sub/b",
      "Knowledge/sub/c",
      "Projects/nexus/index",
    ]);
    const byPath = Object.fromEntries(sources.notes.map((n) => [n.path, n]));
    expect(byPath["Knowledge/a"]).toMatchObject({
      area: "knowledge",
      title: "A",
      category: "dev-tools",
      projects: ["nexus", "monolith"],
      links: ["b", "Projects/nexus/nexus", "b"],
    });
    expect(byPath["Knowledge/sub/c"]).toMatchObject({ title: "c", links: ["a"], projects: [] });
    expect(byPath["Knowledge/sub/c"].category).toBeUndefined();
    expect(byPath["AI-2030/x"]).toMatchObject({ area: "ai2030", title: "x" });
    expect(byPath["Projects/nexus/index"]).toMatchObject({
      area: "project",
      projectId: "nexus",
      title: "index",
      projects: [],
    });
    expect(sources.sharedSections).toHaveLength(2);
    expect(sources.warnings).toEqual([]);
  });

  it("brak tech-stack-wspolny.md daje ostrzeżenie, nie wyjątek", () => {
    const sources = readMapSources();
    expect(sources.sharedSections).toEqual([]);
    expect(sources.notes).toEqual([]);
    expect(sources.warnings.join(" ")).toMatch(/tech-stack-wspolny\.md/);
  });
});

describe("parseCategories", () => {
  it("lista: małe litery, bez pustych", () => {
    expect(parseCategories({ categories: ["Dev-Tools", " ai-tools ", ""] })).toEqual([
      "dev-tools",
      "ai-tools",
    ]);
  });
  it("tekst rozdzielony przecinkami", () => {
    expect(parseCategories({ categories: "a, b" })).toEqual(["a", "b"]);
  });
  it("brak pola albo zły typ daje []", () => {
    expect(parseCategories({})).toEqual([]);
    expect(parseCategories({ categories: 3 })).toEqual([]);
  });
});

describe("readMapSources: pola dla nowej mapy", () => {
  const vault = setupTempVault();

  it("czyta wszystkie kategorie, typ i liczbę słów", () => {
    vault.write(
      "Knowledge/a.md",
      "---\nname: A\ncategories: [Dev-Tools, ai-tools]\ntype: tool\n---\njeden dwa\n\ntrzy\n"
    );
    const note = readMapSources().notes.find((n) => n.path === "Knowledge/a");
    expect(note?.categories).toEqual(["dev-tools", "ai-tools"]);
    expect(note?.category).toBe("dev-tools");
    expect(note?.type).toBe("tool");
    expect(note?.words).toBe(3);
  });

  it("notatka bez frontmattera: brak kategorii i typu", () => {
    vault.write("AI-2030/x.md", "raz dwa");
    const note = readMapSources().notes.find((n) => n.path === "AI-2030/x");
    expect(note?.categories).toEqual([]);
    expect(note?.type).toBeUndefined();
    expect(note?.words).toBe(2);
  });
});

describe("listMapNotePaths", () => {
  const vault = setupTempVault();

  it("zwraca te same pliki, które trafiają do mapy, bez rozszerzenia", () => {
    vault.write("Knowledge/a.md", "a");
    vault.write("Knowledge/_index.md", "i");
    vault.write("Knowledge/attachments/z.md", "z");
    vault.write("Projects/nexus/index.md", "i");
    vault.write("Projects/nexus/tasks.md", "t");
    vault.write("Projects/readme.md", "r");
    vault.write("AI-2030/x.md", "x");
    vault.write("Notes/n.md", "n");
    expect(listMapNotePaths()).toEqual(
      new Set(["Knowledge/a", "Projects/nexus/index", "AI-2030/x"])
    );
  });
});

describe("readNoteBody", () => {
  const vault = setupTempVault();

  it("zwraca treść bez frontmattera albo null", () => {
    vault.write("Knowledge/a.md", "---\nname: A\n---\nTreść\n");
    vault.write("Knowledge/b.md", "Sama treść");
    expect(readNoteBody("Knowledge/a")).toBe("Treść\n");
    expect(readNoteBody("Knowledge/b")).toBe("Sama treść");
    expect(readNoteBody("Knowledge/brak")).toBeNull();
  });
});
