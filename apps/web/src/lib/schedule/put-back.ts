/** The list as it is now, with one removed entry back where it was in `before`. */
export const putBack = <Entry extends { readonly id: string }>(
  before: readonly Entry[],
  now: readonly Entry[],
  id: string
): Entry[] => {
  if (now.some((entry) => entry.id === id)) {
    return [...now];
  }
  const removedAt = before.findIndex((entry) => entry.id === id);
  const removed = before[removedAt];
  if (removed === undefined) {
    return [...now];
  }
  const after = new Set(before.slice(removedAt + 1).map((entry) => entry.id));
  const next = now.findIndex((entry) => after.has(entry.id));
  return now.toSpliced(next === -1 ? now.length : next, 0, removed);
};
