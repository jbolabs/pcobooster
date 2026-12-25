import {
  otherTimeIdsOf,
  rehearsalLines,
} from "@pcobooster/planning-center-models/my-schedule";
import type { MyScheduleService } from "@pcobooster/planning-center-models/my-schedule";
import {
  currentServiceTimes,
  removedTimeNotes,
  serviceTimeNotes,
  timeChangeNote,
} from "@pcobooster/planning-center-models/seen-times";
import type { QueryClient } from "@tanstack/react-query";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { useOrgTimeZone } from "../../lib/environment";
import { planReads } from "../plan/reads";
import { useSeenTimes } from "../plan/use-seen-times";
import type { MyScheduleEntry } from "./data";

export interface TimeLine {
  readonly id: string;
  /** Null until it is known. */
  readonly text: string | null;
  /** It says what changed since the person last looked. */
  readonly isNews: boolean;
}

interface RowTimes {
  readonly services: Date[];
  readonly lines: TimeLine[];
}

const news = ({ id, text }: { id: string; text: string }): TimeLine => ({
  id: `${id}-news`,
  text,
  isNews: true,
});

/**
 * When the person's services start, then a line each for what changed about them and for their
 * rehearsals. Planning Center lists times per plan, so each row reads its own once on screen.
 */
export const useRowTimes = (
  { service, positions }: MyScheduleService<MyScheduleEntry>,
  isOnScreen: boolean
): RowTimes => {
  const context = useProductClient();
  const orgTimeZone = useOrgTimeZone();
  const otherTimeIds = otherTimeIdsOf(positions);
  const { data, isError } = useVisibleQuery({
    ...planReads.times(context, service),
    enabled: isOnScreen,
  });
  const seen = useSeenTimes(service.planId, data, {
    shown: isOnScreen,
    own: { serviceTimes: service.serviceTimes, otherTimeIds },
  });
  const rehearsals =
    data === undefined
      ? otherTimeIds.map((id) => ({
          id,
          text: isError ? "Couldn’t load a rehearsal time" : null,
          isNews: false,
        }))
      : rehearsalLines(service, otherTimeIds, data, orgTimeZone).flatMap(
          ({ id, text }): TimeLine[] => {
            const change = timeChangeNote(seen[id], orgTimeZone);
            const line = { id, text, isNews: false };
            return change === null
              ? [line]
              : [line, news({ id, text: change })];
          }
        );
  return {
    services: currentServiceTimes(service.serviceTimes, seen),
    lines: [
      ...serviceTimeNotes(seen, orgTimeZone).map(news),
      ...rehearsals,
      ...removedTimeNotes(seen, orgTimeZone, ({ isTheirs }) => isTheirs).map(
        news
      ),
    ],
  };
};

/** Reads the times of the rows on screen again, joining any read already on its way. */
export const refreshRowTimes = async (
  cache: QueryClient,
  scope: string
): Promise<void> => {
  await cache.refetchQueries(
    { queryKey: [scope, "planTimes.list"], type: "active" },
    { cancelRefetch: false }
  );
};
