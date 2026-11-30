/// <reference lib="webworker" />
import { force2dLayout } from "./layouts/force2d";
import type { OrbGraph } from "./model";

/** Układ Force poza wątkiem UI (przy 5000 notatek liczy się ~2 s). */
self.onmessage = (e: MessageEvent<OrbGraph>) => {
  const r = force2dLayout(e.data);
  const buffers = [r.positions.buffer, r.centers.buffer, r.radii.buffer];
  if (r.nodeRadii) buffers.push(r.nodeRadii.buffer);
  (self as unknown as Worker).postMessage(r, buffers as ArrayBuffer[]);
};
