/** Podobieństwo Jaccarda dwóch zbiorów cech; dwa puste zbiory = 0. */
export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let common = 0;
  for (const x of a) if (b.has(x)) common += 1;
  return common / (a.size + b.size - common);
}

/**
 * Kolejność węzłów płatu, w której podobne leżą obok siebie: łańcuch zachłanny od węzła z największą liczbą cech,
 * zawsze do najbardziej podobnego nieodwiedzonego (remis: mniejszy indeks). Zwraca indeksy z `members`.
 */
export function similarityOrder(members: number[], features: string[][]): number[] {
  if (members.length <= 2) return [...members];
  const sets = members.map((i) => new Set(features[i]));
  const used = new Uint8Array(members.length);
  let cur = 0;
  for (let k = 1; k < members.length; k += 1) if (sets[k].size > sets[cur].size) cur = k;
  const out = [members[cur]];
  used[cur] = 1;
  for (let step = 1; step < members.length; step += 1) {
    let best = -1;
    let bestSim = -1;
    for (let k = 0; k < members.length; k += 1) {
      if (used[k]) continue;
      const s = jaccard(sets[cur], sets[k]);
      if (s > bestSim) {
        bestSim = s;
        best = k;
      }
    }
    used[best] = 1;
    out.push(members[best]);
    cur = best;
  }
  return out;
}

/** Indeks punktu (x, y ∈ [0, n)) na krzywej Hilberta rzędu n = 2^k: sąsiedzi na krzywej są blisko na płaszczyźnie. */
export function hilbertIndex(n: number, x0: number, y0: number): number {
  let x = x0;
  let y = y0;
  let d = 0;
  for (let s = n / 2; s >= 1; s /= 2) {
    const rx = (x & s) > 0 ? 1 : 0;
    const ry = (y & s) > 0 ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) {
        x = s - 1 - x;
        y = s - 1 - y;
      }
      [x, y] = [y, x];
    }
  }
  return d;
}
