import {
  seenTimesOf,
  seeTimes,
  withOwnTimes,
} from "@pcobooster/planning-center-models/seen-times";
import type {
  OwnTimes,
  SeenTimes,
} from "@pcobooster/planning-center-models/seen-times";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { useEffect, useMemo } from "react";

import { useBrowserStorage } from "@/hooks/use-browser-storage";
import { useSeenSongsDay } from "@/hooks/use-seen-songs";
import {
  parseSeenTimes,
  rememberSeenTimes,
  SEEN_TIMES_STORAGE_KEY,
} from "@/lib/seen-times";

const look = (
  known: SeenTimes | undefined,
  times: readonly PlanTime[],
  today: string,
  own: OwnTimes | undefined
): SeenTimes => {
  const seen = seeTimes(known, times, today);
  return own === undefined ? seen : withOwnTimes(seen, own);
};

/**
 * One plan's times with what changed since this browser last showed them, remembered once they
 * have been `shown`. Times that aren't read yet, or couldn't be, change nothing.
 */
export const useSeenTimes = (
  planId: string,
  times: readonly PlanTime[] | undefined,
  {
    shown,
    own,
  }: {
    shown: boolean;
    /** The times the person is on, where the screen knows. */
    own?: OwnTimes;
  }
): SeenTimes => {
  const [stored] = useBrowserStorage(SEEN_TIMES_STORAGE_KEY);
  const plans = useMemo(() => parseSeenTimes(stored), [stored]);
  const today = useSeenSongsDay();
  useEffect(() => {
    if (shown && times !== undefined) {
      rememberSeenTimes(planId, (known) => look(known, times, today, own));
    }
  }, [own, planId, shown, times, today]);
  return times === undefined
    ? {}
    : look(seenTimesOf(plans, planId), times, today, own);
};
