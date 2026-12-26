import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { DateChange } from "@pcobooster/planning-center-models/date-changes";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import type { QueryClient } from "@tanstack/react-query";

import type { OptimisticSchedulePerson } from "@/hooks/use-schedule-cache-optimism";
import {
  changeDateWithUndo,
  tradeWithUndo,
} from "@/lib/schedule/unschedule-with-undo";

/** Someone's date on one plan, for them to change. */
export interface OwnDate {
  serviceTypeId: string;
  planId: string;
  /** The plan's sort instant as an ISO string. */
  dateKey: string;
  position: TeamPosition;
  person: { personId: string; planPersonId: string; name: string };
}

/** Who takes someone's old date when they change it; null when it is left open. */
export const takesOver = ({
  person,
}: DateChange): OptimisticSchedulePerson | null =>
  person === null
    ? null
    : {
        id: person.personId,
        fullName: person.name,
        photoThumbnailUrl: person.photoThumbnailUrl,
      };

/** Gives someone another date, trading with whoever has it, with Undo. */
export const changeDate = async (
  queryClient: QueryClient,
  { serviceTypeId, planId, dateKey, position, person }: OwnDate,
  change: DateChange,
  orgTimeZone: string
): Promise<void> => {
  const dateLabel = (key: string) =>
    formatCalendarDateLabel(new Date(key), orgTimeZone, "monthDay");
  const dates = {
    first: dateLabel(dateKey),
    second: dateLabel(change.dateKey),
  };
  const { planPersonId, personId } = person;
  const slot = {
    serviceTypeId,
    planId,
    teamId: position.teamId,
    teamName: position.teamName ?? "",
    positionId: position.id,
    positionName: position.name,
  };
  const newSlot = {
    ...slot,
    planId: change.planId,
    positionId: change.position.id,
  };
  const themselves = { id: personId, fullName: person.name };
  const replacement = takesOver(change);
  if (change.person === null || replacement === null) {
    await changeDateWithUndo(
      queryClient,
      { slot: newSlot, person: themselves, left: { planId, planPersonId } },
      dates
    );
    return;
  }
  await tradeWithUndo(
    queryClient,
    {
      first: {
        slot,
        person: replacement,
        replaced: { planPersonId, personId },
      },
      second: {
        slot: newSlot,
        person: themselves,
        replaced: {
          planPersonId: change.person.planPersonId,
          personId: change.person.personId,
        },
      },
    },
    dates
  );
};
