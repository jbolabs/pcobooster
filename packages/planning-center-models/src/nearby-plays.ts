/** Another plan near the one being built that has a song, so nobody sings it twice unawares. */
const NEARBY_DAYS = 28;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ScheduledPlay {
  readonly planId: string | null;
  readonly serviceTypeId: string | null;
  readonly sortDate: Date;
}

/**
 * The nearest other plan with the song: any still to come, or one of another service within four
 * weeks. This service's own past isn't news here, since "2w" already says it.
 */
export const nearbyPlayOf = <Entry extends ScheduledPlay>(
  entries: readonly Entry[],
  plan: {
    readonly planId: string | null;
    readonly serviceTypeId: string | null;
    readonly planDate: Date;
  },
  now: Date
): Entry | null => {
  const gap = ({ sortDate }: Entry) =>
    Math.abs(sortDate.getTime() - plan.planDate.getTime());
  return (
    entries
      .filter(
        (entry) =>
          (entry.planId === null || entry.planId !== plan.planId) &&
          (entry.sortDate > now ||
            (entry.serviceTypeId !== plan.serviceTypeId &&
              gap(entry) <= NEARBY_DAYS * DAY_MS))
      )
      .toSorted((a, b) => gap(a) - gap(b))[0] ?? null
  );
};
