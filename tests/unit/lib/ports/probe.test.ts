import { createServer, type Server } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { isPortListening } from "@/lib/ports/probe";

let server: Server | null = null;

function listen(): Promise<number> {
  return new Promise((resolve) => {
    server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const addr = server!.address();
      resolve(typeof addr === "object" && addr ? addr.port : 0);
    });
  });
}

function close(): Promise<void> {
  return new Promise((resolve) => (server ? server.close(() => resolve()) : resolve()));
}

afterEach(async () => {
  await close();
  server = null;
});

describe("isPortListening", () => {
  it("returns true for a listening port", async () => {
    const port = await listen();
    expect(await isPortListening(port)).toBe(true);
  });

  it("returns false for a closed port", async () => {
    const port = await listen();
    await close();
    server = null;
    expect(await isPortListening(port)).toBe(false);
  });

  it("returns false when connection does not finish within timeoutMs", async () => {
    const started = Date.now();
    const result = await isPortListening(81, { host: "10.255.255.1", timeoutMs: 50 });
    expect(result).toBe(false);
    expect(Date.now() - started).toBeLessThan(500);
  });
});
