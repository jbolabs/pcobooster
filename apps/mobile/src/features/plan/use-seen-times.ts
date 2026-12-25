import {
  lookAtTimes,
  seenTimesOf,
} from "@pcobooster/planning-center-models/seen-times";
import type {
  OwnTimes,
  SeenTimes,
} from "@pcobooster/planning-center-models/seen-times";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useProductClient } from "../../app-shell/queries";
import {
  useReadVisibility,
  useVisibleQuery,
} from "../../app-shell/visible-queries";
import { rememberTimes, seenTimesQuery } from "./seen-times";
import { useSeenDay } from "./use-seen-songs";

/**
 * One plan's times with what changed since this device last showed them, remembered once they are
 * `shown` on the screen in front. Times that aren't read yet, or couldn't be, change nothing.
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
  const cache = useQueryClient();
  const { scope } = useProductClient();
  const { data: plans = [] } = useVisibleQuery(seenTimesQuery(scope));
  const today = useSeenDay();
  const isInFront = useReadVisibility();
  useEffect(() => {
    if (isInFront && shown && times !== undefined) {
      rememberTimes(cache, scope, planId, (known) =>
        lookAtTimes(known, times, today, own)
      );
    }
  }, [cache, isInFront, own, planId, scope, shown, times, today]);
  return times === undefined
    ? {}
    : lookAtTimes(seenTimesOf(plans, planId), times, today, own);
};
