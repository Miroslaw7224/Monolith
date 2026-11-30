import { force2dLayout } from "./layouts/force2d";
import type { LayoutResult } from "./layouts/types";
import type { OrbGraph } from "./model";

/** Układ Force w Web Workerze; bez obsługi workerów liczy w wątku głównym. */
export function computeForce(g: OrbGraph): Promise<LayoutResult> {
  if (typeof Worker === "undefined") return Promise.resolve(force2dLayout(g));
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("./force.worker.ts", import.meta.url));
    } catch {
      resolve(force2dLayout(g));
      return;
    }
    worker.onmessage = (e: MessageEvent<LayoutResult>) => {
      worker.terminate();
      resolve(e.data);
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(force2dLayout(g));
    };
    worker.postMessage(g);
  });
}
