import { createConnection } from "node:net";

export interface ProbeOptions {
  host?: string;
  timeoutMs?: number;
}

/** Czy pod `host:port` ktoś słucha (próba połączenia TCP). Nigdy nie rzuca; po `timeoutMs` zwraca `false`. */
export function isPortListening(port: number, opts: ProbeOptions = {}): Promise<boolean> {
  const { host = "127.0.0.1", timeoutMs = 300 } = opts;
  return new Promise((resolve) => {
    const socket = createConnection({ port, host });
    const done = (result: boolean) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}
