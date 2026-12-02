// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = fs.readFileSync(path.join(process.cwd(), "src/features/app-tabs/app-tabs.css"), "utf8");

describe("app-tabs.css", () => {
  // Zmienne typografii są zdefiniowane tylko wewnątrz kontenerów widoków, a pasek leży nad nimi:
  // bez zapasowej wartości deklaracja `font` byłaby nieprawidłowa.
  it.each(["--fs-sm", "--font-body"])("%s ma wartość zapasową", (name) => {
    const uses = css.match(new RegExp(`var\\(${name}[^)]*\\)`, "g")) ?? [];
    expect(uses.length).toBeGreaterThan(0);
    for (const use of uses) expect(use).toContain(",");
  });
});
