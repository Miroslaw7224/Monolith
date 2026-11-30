/** Wyszukiwanie rozmyte notatek (§6.3), bez biblioteki. */

/** Małe litery, bez znaków diakrytycznych (NFD), `ł` → `l`. */
export function normalize(s: string): string {
  return s.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "");
}

const WORD_START = /[\s\-_/]/;

/**
 * Wynik dopasowania `q` w `text` (już po `normalize`). Ciągłe od indeksu `i`: `2 + (początek słowa ? 1 : 0) − i/1000`;
 * inaczej podsekwencja: `1 − luki/(luki + len(q))` (nie zależy od długości tekstu); brak dopasowania = 0.
 */
export function score(q: string, text: string): number {
  if (q === "") return 0;
  let best = 0;
  let from = text.indexOf(q);
  while (from >= 0) {
    const wordStart = from === 0 || WORD_START.test(text[from - 1]);
    best = Math.max(best, 2 + (wordStart ? 1 : 0) - from / 1000);
    from = text.indexOf(q, from + 1);
  }
  if (best > 0) return best;
  let k = 0;
  let first = -1;
  let last = -1;
  for (let i = 0; i < text.length && k < q.length; i += 1) {
    if (text[i] === q[k]) {
      if (first < 0) first = i;
      last = i;
      k += 1;
    }
  }
  if (k < q.length) return 0;
  const gaps = last - first + 1 - q.length;
  return 1 - gaps / (gaps + q.length);
}

export type SearchItem = { i: number; label: string; id: string };
export type SearchHit = { i: number; score: number };

/**
 * Trafienia po etykiecie i nazwie pliku z `id` (ostatni człon ścieżki: prefiks `Knowledge/` zawyżałby podsekwencje),
 * lepszy z wyników, malejąco; remis: krótsza etykieta, potem id.
 */
export function search(query: string, items: SearchItem[]): SearchHit[] {
  const q = normalize(query.trim());
  if (q === "") return [];
  const hits: (SearchHit & { label: string; id: string })[] = [];
  for (const it of items) {
    const file = it.id.slice(it.id.lastIndexOf("/") + 1);
    const s = Math.max(score(q, normalize(it.label)), score(q, normalize(file)));
    if (s > 0) hits.push({ i: it.i, score: s, label: it.label, id: it.id });
  }
  hits.sort(
    (a, b) =>
      b.score - a.score ||
      a.label.length - b.label.length ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
  return hits.map(({ i, score: s }) => ({ i, score: s }));
}
