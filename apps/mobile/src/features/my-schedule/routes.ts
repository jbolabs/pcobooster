/** Where the person's own schedule lives. */
export const MY_SCHEDULE_PATH = "/services/my-schedule";

/** Test ids for UI automation. */
export const myScheduleTestIds = {
  link: "my-schedule-link",
  screen: "my-schedule",
  acceptAll: "my-schedule-accept-all",
  accept: (entryId: string) => `my-schedule-accept-${entryId}`,
  decline: (entryId: string) => `my-schedule-decline-${entryId}`,
  more: (entryId: string) => `my-schedule-more-${entryId}`,
  day: (dayKey: string) => `my-schedule-day-${dayKey}`,
  monthNext: "my-schedule-month-next",
  reason: "my-schedule-reason",
  block: "my-schedule-block",
  allComing: "my-schedule-all-coming",
  allSongs: "my-schedule-all-songs",
  song: (songId: string) => `my-schedule-song-${songId}`,
  unblock: (blockoutId: string) => `my-schedule-unblock-${blockoutId}`,
} as const;
