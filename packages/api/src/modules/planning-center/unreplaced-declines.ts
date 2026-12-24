/** Someone's place in a position, with when Planning Center recorded it. */
export interface TimedAssignment {
  personId: string | null;
  declined: boolean;
  /** When they were put on the position; null when Planning Center left it out. */
  createdAt: string | null;
  /** When they last answered; null when Planning Center left it out. */
  statusUpdatedAt: string | null;
}

const toTime = (value: string | null): number | null => {
  const time = value === null ? Number.NaN : Date.parse(value);
  return Number.isNaN(time) ? null : time;
};

/**
 * The declines on one position that nobody has covered, oldest first. Planning Center keeps a
 * declined request after someone else takes the spot and doesn't link the two, so each person
 * added after a decline counts as covering the oldest one left. Someone who declined and is back
 * on the position has no decline.
 */
export const unreplacedDeclines = <Assignment extends TimedAssignment>(
  assignments: readonly Assignment[]
): Assignment[] => {
  const active = assignments.filter(({ declined }) => !declined);
  const activeIds = new Set(active.map(({ personId }) => personId));
  const joined = active
    .map(({ createdAt }) => toTime(createdAt))
    .filter((time) => time !== null)
    .toSorted((a, b) => a - b);
  const declines = assignments
    .filter(
      ({ declined, personId }) =>
        declined && personId !== null && !activeIds.has(personId)
    )
    .toSorted(
      (a, b) =>
        (toTime(a.statusUpdatedAt) ?? Number.POSITIVE_INFINITY) -
        (toTime(b.statusUpdatedAt) ?? Number.POSITIVE_INFINITY)
    );
  return declines.filter(({ statusUpdatedAt }) => {
    const declinedAt = toTime(statusUpdatedAt);
    const cover =
      declinedAt === null ? -1 : joined.findIndex((time) => time > declinedAt);
    if (cover === -1) {
      return true;
    }
    joined.splice(cover, 1);
    return false;
  });
};
