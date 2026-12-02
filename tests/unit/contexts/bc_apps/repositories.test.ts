// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readApps } from "@/contexts/bc_apps/repositories";
import { setupTempVault } from "../../helpers/tempVault";

const vault = setupTempVault();
const seed = (yaml: string) => vault.write("Apps/apps.yaml", yaml);

const DESIGN_OS = `version: 1
apps:
  - id: design-os
    name: Design OS
    url: http://127.0.0.1:3102
    port: 3102
    icon: "🎨"
    created: 2026-12-02
`;

describe("apps repository", () => {
  it("missing file gives empty list", () => {
    expect(readApps()).toEqual({ apps: [], skipped: 0 });
  });

  it("reads valid entry", () => {
    seed(DESIGN_OS);
    const { apps, skipped } = readApps();
    expect(skipped).toBe(0);
    expect(apps).toHaveLength(1);
    expect(apps[0]).toMatchObject({
      id: "design-os",
      name: "Design OS",
      url: "http://127.0.0.1:3102",
      port: 3102,
      icon: "🎨",
    });
  });

  it("skips entry with foreign host", () => {
    seed(
      `apps:\n  - id: x\n    name: X\n    url: http://example.com:3102\n    port: 3102\n    icon: x\n`
    );
    expect(readApps()).toEqual({ apps: [], skipped: 1 });
  });

  it("skips entries with missing fields, bad port and duplicate id", () => {
    seed(`apps:
  - id: a
    name: A
    url: http://127.0.0.1:3000
    port: 3000
    icon: a
  - name: NoId
    url: http://127.0.0.1:3001
    port: 3001
  - id: b
    name: B
    url: http://127.0.0.1:3002
    port: 0
  - id: c
    name: C
    url: http://127.0.0.1:3003
    port: 70000
  - id: d
    name: D
    url: http://127.0.0.1:3004
    port: abc
  - id: a
    name: Dup
    url: http://127.0.0.1:3005
    port: 3005
`);
    const { apps, skipped } = readApps();
    expect(apps.map((a) => a.id)).toEqual(["a"]);
    expect(skipped).toBe(5);
  });

  it("accepts localhost, https and numeric string port; icon defaults to first letter", () => {
    seed(
      `apps:\n  - id: l\n    name: Lokalna\n    url: https://localhost:4000\n    port: "4000"\n`
    );
    const { apps } = readApps();
    expect(apps).toHaveLength(1);
    expect(apps[0]).toMatchObject({ port: 4000, icon: "L" });
  });

  it("reads optional start", () => {
    seed(
      `apps:\n  - id: g\n    name: G\n    url: http://127.0.0.1:3000\n    port: 3000\n    start: "bash start.sh"\n`
    );
    expect(readApps().apps[0].start).toBe("bash start.sh");
  });

  it("start is undefined when missing or blank", () => {
    seed(
      `apps:\n  - id: a\n    name: A\n    url: http://127.0.0.1:3000\n    port: 3000\n  - id: b\n    name: B\n    url: http://127.0.0.1:3001\n    port: 3001\n    start: "  "\n`
    );
    const { apps } = readApps();
    expect(apps[0].start).toBeUndefined();
    expect(apps[1].start).toBeUndefined();
  });

  it("reads optional dir", () => {
    seed(
      `apps:\n  - id: p\n    name: P\n    url: http://127.0.0.1:8000\n    port: 8000\n    dir: ~/projects/Portfolio\n    start: npm start\n`
    );
    expect(readApps().apps[0]).toMatchObject({ dir: "~/projects/Portfolio", start: "npm start" });
  });

  it("dir is undefined when missing or blank", () => {
    seed(
      `apps:\n  - id: a\n    name: A\n    url: http://127.0.0.1:3000\n    port: 3000\n  - id: b\n    name: B\n    url: http://127.0.0.1:3001\n    port: 3001\n    dir: "  "\n`
    );
    const { apps } = readApps();
    expect(apps[0].dir).toBeUndefined();
    expect(apps[1].dir).toBeUndefined();
  });
});
