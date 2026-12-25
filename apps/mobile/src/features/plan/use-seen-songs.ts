import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  seenSongsOf,
  seeSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import type { SeenSongs } from "@pcobooster/planning-center-models/seen-songs";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useProductClient } from "../../app-shell/queries";
import {
  useReadVisibility,
  useVisibleQuery,
} from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { rememberSongs, seenSongsQuery } from "./seen-songs";
import type { ShownPlan } from "./seen-songs";

const useToday = (): string =>
  formatCalendarDayInTimeZone(useClock().now(), useOrgTimeZone());

/** Compares a plan's songs with what this device last showed the person. */
export const useCompareSongs = () => {
  const { data: plans = [] } = useVisibleQuery(
    seenSongsQuery(useProductClient().scope)
  );
  const today = useToday();
  return (planId: string, items: readonly PlanItem[]): SeenSongs =>
    seeSongs(seenSongsOf(plans, planId), items, today);
};

/** Remembers plans once they are `shown` on the screen in front. */
export const useRememberSongs = (
  shown: readonly ShownPlan[],
  isOwn = false
): void => {
  const cache = useQueryClient();
  const { scope } = useProductClient();
  const today = useToday();
  const isInFront = useReadVisibility();
  useEffect(() => {
    if (isInFront && shown.length > 0) {
      rememberSongs(cache, scope, shown, today, isOwn);
    }
  }, [cache, isInFront, isOwn, scope, shown, today]);
};
