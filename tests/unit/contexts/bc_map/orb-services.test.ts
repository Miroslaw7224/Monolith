// @vitest-environment node
/** Nowa mapa (spec 2026-11-30-mapa-orb §4): narzędzia, fragment notatki, biała lista. */
import { beforeEach, describe, expect, it } from "vitest";
import { NotFoundError } from "@/lib/errors";
import {
  composeGraph,
  getGraph,
  getNotePreview,
  safeToolUrl,
  shortToolLabel,
  toExcerpt,
} from "@/contexts/bc_map/services";
import { boundaryRegistry, REGISTRY_PATH } from "../../helpers/boundaryRegistry";
import { setupTempVault } from "../../helpers/tempVault";

describe("toExcerpt", () => {
  it("usuwa nagłówki, linki i znaczniki Markdown", () => {
    expect(
      toExcerpt("# Tytuł\n\nTo jest **ważne** [[supabase|Supabase]]\ni [link](http://x).")
    ).toBe("To jest ważne Supabase i link.");
  });
  it("link bez aliasu zostaje celem", () => {
    expect(toExcerpt("[[a/b]] x")).toBe("a/b x");
  });
  it("długi tekst: ≤ 401 znaków, kończy się wielokropkiem, bez uciętego słowa", () => {
    const out = toExcerpt("słowo ".repeat(500));
    expect(out.length).toBeLessThanOrEqual(401);
    expect(out.endsWith("…")).toBe(true);
    expect(
      out
        .slice(0, -1)
        .split(" ")
        .every((w) => w === "słowo")
    ).toBe(true);
  });
  it("pomija bloki kodu i cytaty zostawia jako tekst", () => {
    expect(toExcerpt("> cytat\n\n```\nkod\n```\nkoniec")).toBe("cytat koniec");
  });
});

describe("safeToolUrl", () => {
  it("przepuszcza tylko http i https", () => {
    expect(safeToolUrl("https://a.pl")).toBe("https://a.pl/");
    expect(safeToolUrl("http://a.pl/x")).toBe("http://a.pl/x");
    expect(safeToolUrl("javascript:alert(1)")).toBeNull();
    expect(safeToolUrl("ftp://x")).toBeNull();
    expect(safeToolUrl("nie-url")).toBeNull();
  });
});

describe("shortToolLabel", () => {
  it("bierze część tytułu przed separatorem i dekoduje encje", () => {
    expect(shortToolLabel("Firebase | Google&apos;s Platform", "https://firebase.google.com")).toBe(
      "Firebase"
    );
    expect(shortToolLabel("DigitalOcean: AI Cloud", "https://digitalocean.com")).toBe(
      "DigitalOcean"
    );
  });
  it("tytuł dłuższy niż 22 znaki → host (heks ma mało miejsca)", () => {
    expect(shortToolLabel("The AI workspace that works for you.", "https://www.notion.com/")).toBe(
      "notion.com"
    );
  });
  it("pusty tytuł → host", () => {
    expect(shortToolLabel("", "https://www.supabase.com/x")).toBe("supabase.com");
  });
});

describe("composeGraph: pola nowej mapy", () => {
  it("przenosi categories, type, words i tools", () => {
    const g = composeGraph(
      [],
      {
        sharedSections: [],
        warnings: [],
        notes: [
          {
            path: "Knowledge/a",
            area: "knowledge",
            title: "A",
            category: "x",
            categories: ["x", "y"],
            type: "tool",
            words: 7,
            projects: [],
            links: [],
          },
        ],
      },
      [{ id: "t1", label: "T", url: "https://t.pl/" }]
    );
    expect(g.nodes[0]).toMatchObject({ categories: ["x", "y"], type: "tool", words: 7 });
    expect(g.tools).toEqual([{ id: "t1", label: "T", url: "https://t.pl/" }]);
  });
});

describe("getNotePreview i getGraph (tymczasowy vault)", () => {
  const vault = setupTempVault();

  beforeEach(() => {
    vault.write(REGISTRY_PATH, boundaryRegistry("/tmp/alfa", "/tmp/beta"));
    vault.write("Knowledge/a.md", "---\nname: A\ncategories: [x]\n---\nTo jest **ważne**.\n");
    vault.write("Projects/alfa/index.md", "Alfa opis");
    vault.write("Projects/alfa/tasks.md", "zadania");
    vault.write("Projects/beta/index.md", "Tajne etatowe");
  });

  it("znana notatka → fragment i pełna treść bez frontmattera", () => {
    expect(getNotePreview("Knowledge/a")).toEqual({
      id: "Knowledge/a",
      excerpt: "To jest ważne.",
      body: "To jest **ważne**.\n",
    });
    expect(getNotePreview("Projects/alfa/index")).toEqual({
      id: "Projects/alfa/index",
      excerpt: "Alfa opis",
      body: "Alfa opis",
    });
  });

  it("id spoza mapy → NotFoundError", () => {
    for (const id of ["../CLAUDE", "Work/x", "Projects/alfa/tasks", "Knowledge/brak", "Notes/n"]) {
      expect(() => getNotePreview(id)).toThrow(NotFoundError);
    }
  });

  it("plik projektu etatowego → bez treści", () => {
    expect(getNotePreview("Projects/beta/index")).toEqual({
      id: "Projects/beta/index",
      excerpt: null,
      body: null,
      hidden: "work",
    });
  });

  it("tools: tylko ulubione z adresem http(s)", async () => {
    vault.write(
      "Resources/resources.yaml",
      [
        "version: 1",
        "resources:",
        "  - id: r1",
        "    title: Supabase | Postgres",
        "    url: https://supabase.com",
        "    description: d",
        "    favorite: true",
        "  - id: r2",
        "    title: Zwykły",
        "    url: https://zwykly.pl",
        "    description: d",
        "    favorite: false",
        "  - id: r3",
        "    title: Zły",
        "    url: javascript:alert(1)",
        "    description: d",
        "    favorite: true",
        "",
      ].join("\n")
    );
    const g = await getGraph();
    expect(g.tools).toEqual([{ id: "r1", label: "Supabase", url: "https://supabase.com/" }]);
    expect(g.warnings.some((w) => w.startsWith("Mapa: zasób"))).toBe(true);
  });

  it("brak pliku zasobów → tools: []", async () => {
    const g = await getGraph();
    expect(g.tools).toEqual([]);
  });
});
