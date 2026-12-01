// @vitest-environment node
import { describe, expect, it } from "vitest";
import { extractBrainLinks, type BrainContext } from "@/contexts/bc_map/services";

const ctx: BrainContext = {
  home: "/home/u",
  projects: [
    { id: "nexus", localPath: "~/projects/Brain_7224/NEXUS" },
    { id: "monolith", localPath: "~/projects/Brain_7224/Monolith" },
    { id: "cg", localPath: "~/work/cg" },
  ],
  noteIds: new Set(["Knowledge/kodeks"]),
  skillGroups: new Map([
    ["pomocnicy-hc", "skill:workflow"],
    ["segreguj-inbox", "skill:workflow"],
  ]),
};

const links = (text: string) => extractBrainLinks(text, ctx);

describe("extractBrainLinks", () => {
  it("ścieżka do notatki w Vault: note (nie project nexus)", () => {
    expect(links("`~/projects/Brain_7224/NEXUS/Vault/Knowledge/kodeks.md`")).toEqual([
      { kind: "note", id: "Knowledge/kodeks" },
    ]);
  });

  it("polecenie ze ścieżką w repo projektu: project", () => {
    // Zakazane znaki (`<`, `|`) liczą się w pierwszym tokenie, nie w całym poleceniu.
    expect(
      links(
        '`~/projects/Brain_7224/Monolith/scripts/ask-helper.sh [--role advice|review] <agy|cursor> "prompt"`'
      )
    ).toEqual([{ kind: "project", id: "monolith" }]);
    expect(links("`hc keys <terminal> enter`")).toEqual([]);
  });

  it("skille po slugu, także z wiodącym /", () => {
    expect(links("`pomocnicy-hc` i `/segreguj-inbox`")).toEqual([
      { kind: "skill", slug: "pomocnicy-hc", groupId: "skill:workflow" },
      { kind: "skill", slug: "segreguj-inbox", groupId: "skill:workflow" },
    ]);
  });

  it("id projektu tylko jako cały fragment", () => {
    expect(links("`cg`")).toEqual([{ kind: "project", id: "cg" }]);
    expect(links("projekt cg w zdaniu")).toEqual([]);
  });

  it("pliki spoza mapy: leaf z nazwą pliku", () => {
    expect(links("`~/.gemini/AGENTS.md` i `.cursor/rules/hc-gotowe.mdc`")).toEqual([
      { kind: "leaf", label: "AGENTS.md" },
      { kind: "leaf", label: "hc-gotowe.mdc" },
    ]);
  });

  it("plik roboczy projektu w Vault: project z folderu Vault", () => {
    expect(links("`~/projects/Brain_7224/NEXUS/Vault/Projects/monolith/tasks.md`")).toEqual([
      { kind: "project", id: "monolith" },
    ]);
  });

  it("Vault/_index.md: leaf", () => {
    expect(links("`Vault/_index.md`")).toEqual([{ kind: "leaf", label: "_index.md" }]);
  });

  it("projekt firmowy: sam link, bez dodatkowych pól", () => {
    const [link] = links("`cg`");
    expect(Object.keys(link).sort()).toEqual(["id", "kind"]);
  });

  it("pominięte: znaczniki, polecenia, URL-e, kotwice", () => {
    expect(links("`<rola>-<projekt>` `hc send` [x](https://x.com/a) [y](#sekcja)")).toEqual([]);
  });

  it("ścieżka w bloku kodu: pominięta", () => {
    expect(links("```\n`~/projects/Brain_7224/Monolith/x.sh`\n```")).toEqual([]);
  });

  it("duplikaty raz, kolejność pierwszego wystąpienia", () => {
    expect(links("`cg` `cg` `pomocnicy-hc`")).toEqual([
      { kind: "project", id: "cg" },
      { kind: "skill", slug: "pomocnicy-hc", groupId: "skill:workflow" },
    ]);
  });

  it("najwyżej 24 liście", () => {
    const text = Array.from({ length: 30 }, (_, i) => `\`~/x/plik${i}.sh\``).join(" ");
    const out = links(text);
    expect(out).toHaveLength(24);
    expect(out[0]).toEqual({ kind: "leaf", label: "plik0.sh" });
    expect(out[23]).toEqual({ kind: "leaf", label: "plik23.sh" });
  });

  it("cel linku markdown", () => {
    expect(links("[kodeks](~/projects/Brain_7224/NEXUS/Vault/Knowledge/kodeks.md)")).toEqual([
      { kind: "note", id: "Knowledge/kodeks" },
    ]);
  });

  it("słowa bez ścieżki i nieznane id: pominięte", () => {
    expect(links("`head` `cursor-nexus` `2>&1` `git show|diff` `--fix`")).toEqual([]);
  });

  it("najdłuższy prefiks na granicy /", () => {
    const c2 = {
      ...ctx,
      projects: [...ctx.projects, { id: "cg-2", localPath: "~/work/cg-2" }],
    };
    expect(extractBrainLinks("`~/work/cg-2/a.md` `~/work/cg/b.md`", c2)).toEqual([
      { kind: "project", id: "cg-2" },
      { kind: "project", id: "cg" },
    ]);
  });

  it("remis długości ścieżek: alfabetycznie po id", () => {
    const c2 = {
      ...ctx,
      projects: [
        { id: "zeta", localPath: "~/same" },
        { id: "alfa", localPath: "~/same" },
      ],
    };
    expect(extractBrainLinks("`~/same/x.sh`", c2)).toEqual([{ kind: "project", id: "alfa" }]);
  });

  it("bez projektu nexus: ścieżka Vault nie jest notatką", () => {
    const c2 = { ...ctx, projects: ctx.projects.filter((p) => p.id !== "nexus") };
    expect(
      extractBrainLinks("`~/projects/Brain_7224/NEXUS/Vault/Knowledge/kodeks.md`", c2)
    ).toEqual([{ kind: "leaf", label: "kodeks.md" }]);
  });

  it("względna ścieżka Vault/…: notatka", () => {
    expect(links("`Vault/Knowledge/kodeks.md`")).toEqual([
      { kind: "note", id: "Knowledge/kodeks" },
    ]);
  });

  it("limit dotyczy tylko liści", () => {
    const leaves = Array.from({ length: 30 }, (_, i) => `\`~/x/plik${i}.sh\``).join(" ");
    const out = links(`${leaves} \`cg\` \`Vault/Knowledge/kodeks.md\``);
    expect(out).toHaveLength(26);
    expect(out.slice(24)).toEqual([
      { kind: "project", id: "cg" },
      { kind: "note", id: "Knowledge/kodeks" },
    ]);
  });

  it("liście o tej samej nazwie pliku: raz", () => {
    expect(links("`~/.gemini/AGENTS.md` `AGENTS.md`")).toEqual([
      { kind: "leaf", label: "AGENTS.md" },
    ]);
  });

  it("skill z argumentem (spacja, bez ścieżki): pominięty", () => {
    expect(links("`/segreguj-inbox teraz`")).toEqual([]);
  });
});
