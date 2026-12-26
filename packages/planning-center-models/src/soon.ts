const SOON_MS = 7 * 24 * 60 * 60 * 1000;

/** Whether an instant is in the next seven days, when what a plan still needs is pressing. */
export const isWithinWeek = (instant: Date, now: Date): boolean => {
  const ahead = instant.getTime() - now.getTime();
  return ahead > 0 && ahead <= SOON_MS;
};
