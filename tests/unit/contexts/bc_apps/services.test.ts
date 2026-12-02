// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockProbe = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ports/probe", () => ({ isPortListening: mockProbe }));

import { listApps } from "@/contexts/bc_apps/services";
import { setupTempVault } from "../../helpers/tempVault";

const vault = setupTempVault();

beforeEach(() => {
  mockProbe.mockReset();
});

describe("apps services", () => {
  it("sets running from port status for each app", async () => {
    vault.write(
      "Apps/apps.yaml",
      `apps:
  - id: a
    name: A
    url: http://127.0.0.1:3102
    port: 3102
    icon: a
  - id: b
    name: B
    url: http://127.0.0.1:3103
    port: 3103
    icon: b
`
    );
    mockProbe.mockImplementation(async (port: number) => port === 3102);
    const { apps, skipped } = await listApps();
    expect(skipped).toBe(0);
    expect(apps.map((a) => [a.id, a.running])).toEqual([
      ["a", true],
      ["b", false],
    ]);
  });
});
