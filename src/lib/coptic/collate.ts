import { LETTER_ORDER } from "./alphabet";
import { searchKey } from "./normalize";

/**
 * Compare two Coptic strings in alphabet order (DECISIONS.md D-04), not code-point order.
 * Marks are ignored first; strings that differ only in marks are then ordered unmarked first.
 */
export function compareCoptic(a: string, b: string): number {
  const ka = [...searchKey(a)];
  const kb = [...searchKey(b)];
  const n = Math.min(ka.length, kb.length);
  for (let i = 0; i < n; i++) {
    if (ka[i] === kb[i]) continue;
    const oa = LETTER_ORDER.get(ka[i]) ?? (ka[i] === " " ? 0 : 1000 + ka[i].codePointAt(0)!);
    const ob = LETTER_ORDER.get(kb[i]) ?? (kb[i] === " " ? 0 : 1000 + kb[i].codePointAt(0)!);
    if (oa !== ob) return oa - ob;
  }
  if (ka.length !== kb.length) return ka.length - kb.length;
  const ma = searchKey(a, { ignoreJinkim: false, ignoreOverlines: false });
  const mb = searchKey(b, { ignoreJinkim: false, ignoreOverlines: false });
  return ma.length - mb.length || (ma < mb ? -1 : ma > mb ? 1 : 0);
}

export function sortCoptic<T>(items: T[], key: (t: T) => string): T[] {
  return [...items].sort((x, y) => compareCoptic(key(x), key(y)));
}
