/**
 * Simple rotation [#22]: round-robin over the playable ads, never the same ad twice in a row
 * when another is available. Returns the index into `adIds`, or -1 if none.
 */
export function nextAdIndex(adIds: readonly string[], lastAdId: string | null, cursor: number): number {
  const n = adIds.length;
  if (n === 0) return -1;
  for (let step = 0; step < n; step++) {
    const i = (((cursor + step) % n) + n) % n;
    if (n === 1 || adIds[i] !== lastAdId) return i;
  }
  return -1;
}
