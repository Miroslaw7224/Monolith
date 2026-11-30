import { force2dLayout } from "./layouts/force2d";
import type { LayoutResult } from "./layouts/types";
import type { OrbGraph } from "./model";

export type ForceJob = { result: Promise<LayoutResult>; cancel: () => void };

/** Układ Force w Web Workerze; bez obsługi workerów liczy w wątku głównym. `cancel` przerywa worker. */
export function computeForce(g: OrbGraph): ForceJob {
  if (typeof Worker === "undefined") {
    return { result: Promise.resolve(force2dLayout(g)), cancel: () => {} };
  }
  let worker: Worker | null = null;
  const result = new Promise<LayoutResult>((resolve) => {
    try {
      worker = new Worker(new URL("./force.worker.ts", import.meta.url));
    } catch {
      resolve(force2dLayout(g));
      return;
    }
    worker.onmessage = (e: MessageEvent<LayoutResult>) => {
      worker?.terminate();
      resolve(e.data);
    };
    worker.onerror = () => {
      worker?.terminate();
      resolve(force2dLayout(g));
    };
    worker.postMessage(g);
  });
  return { result, cancel: () => worker?.terminate() };
}
