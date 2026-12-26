import { createWindowRosters } from "@pcobooster/client/window-rosters";
import type { WindowRosters } from "@pcobooster/client/window-rosters";
import type { QueryClient } from "@tanstack/react-query";

const byClient = new WeakMap<QueryClient, WindowRosters>();

/** The rosters this tab has read for plan-window histories. */
export const windowRostersOf = (queryClient: QueryClient): WindowRosters => {
  const existing = byClient.get(queryClient);
  if (existing !== undefined) {
    return existing;
  }
  const created = createWindowRosters();
  byClient.set(queryClient, created);
  return created;
};
