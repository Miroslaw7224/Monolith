/** Jasność przygaszonych węzłów (izolacja kategorii, wyszukiwanie): 15%. */
export const DIMMED = 0.15;

/**
 * Jasność każdego węzła: izolowana kategoria i trafienia wyszukiwania zostają jasne, reszta `DIMMED`.
 * Oba filtry naraz: jasne tylko trafienia w izolowanej kategorii.
 */
export function computeDim(
  clusterOf: Uint16Array,
  isolated: number | null,
  hits: Set<number> | null
): Float32Array {
  const out = new Float32Array(clusterOf.length);
  for (let i = 0; i < clusterOf.length; i += 1) {
    const inCluster = isolated === null || clusterOf[i] === isolated;
    const inHits = hits === null || hits.has(i);
    out[i] = inCluster && inHits ? 1 : DIMMED;
  }
  return out;
}
