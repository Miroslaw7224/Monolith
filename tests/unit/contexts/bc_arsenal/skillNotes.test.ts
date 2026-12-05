import { describe, expect, it } from "vitest";
import {
  listNewSkillNotes,
  markSkillNotesReported,
  parseSkillNotes,
} from "@/contexts/bc_arsenal/services";
import { setupTempVault } from "../../helpers/tempVault";

const vault = setupTempVault();

describe("parseSkillNotes", () => {
  it("czyta nowe i zgłoszone uwagi, pomija linie spoza formatu", () => {
    const text = [
      "# Uwagi",
      "",
      "- [ ] 2026-12-05 — krok 3 jest nieaktualny, zawsze sprawdź flagę, bo zniknęła",
      "- [x] 2026-12-04 — stara uwaga",
      "- [ ] bez-daty — zły format",
      "dowolny tekst",
    ].join("\n");
    expect(parseSkillNotes("handoff", text)).toEqual([
      {
        slug: "handoff",
        date: "2026-12-05",
        text: "krok 3 jest nieaktualny, zawsze sprawdź flagę, bo zniknęła",
        reported: false,
      },
      { slug: "handoff", date: "2026-12-04", text: "stara uwaga", reported: true },
    ]);
  });
});

describe("pliki z końcami linii CRLF", () => {
  it("parsuje uwagi bez znaku \\r w treści i oznacza je (vault normalizuje CRLF do LF)", async () => {
    vault.write(
      "Arsenal/Skills/a/uwagi.md",
      "- [ ] 2026-12-05 — jeden\r\n- [ ] 2026-12-05 — dwa\r\n"
    );
    const notes = listNewSkillNotes();
    expect(notes.map((n) => n.text)).toEqual(["jeden", "dwa"]);
    await markSkillNotesReported([notes[0]]);
    expect(vault.read("Arsenal/Skills/a/uwagi.md")).toBe(
      "- [x] 2026-12-05 — jeden\n- [ ] 2026-12-05 — dwa\n"
    );
  });
});

describe("listNewSkillNotes", () => {
  it("zwraca tylko nowe uwagi, także z folderu bez skill.md", () => {
    vault.write("Arsenal/Skills/a/uwagi.md", "- [ ] 2026-12-05 — nowa\n- [x] 2026-12-01 — stara\n");
    vault.write("Arsenal/Skills/b/skill.md", "---\nname: b\n---\nTreść\n");
    expect(listNewSkillNotes().map((n) => `${n.slug}:${n.text}`)).toEqual(["a:nowa"]);
  });
});

describe("markSkillNotesReported", () => {
  it("zmienia tylko wskazane linie, resztę pliku zostawia bajtowo", async () => {
    const original = "# Uwagi\n- [ ] 2026-12-05 — jeden\n\n- [ ] 2026-12-05 — dwa\nnotka\n";
    vault.write("Arsenal/Skills/a/uwagi.md", original);
    const [first] = listNewSkillNotes();
    await markSkillNotesReported([first]);
    expect(vault.read("Arsenal/Skills/a/uwagi.md")).toBe(
      "# Uwagi\n- [x] 2026-12-05 — jeden\n\n- [ ] 2026-12-05 — dwa\nnotka\n"
    );
  });
});
