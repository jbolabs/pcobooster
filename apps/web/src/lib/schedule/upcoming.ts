/** Whether a plan's date, as an ISO instant, is still ahead. */
export const isUpcoming = (dateKey: string): boolean =>
  new Date(dateKey).getTime() > Date.now();
