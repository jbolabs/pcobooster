import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { DateTrade } from "@pcobooster/planning-center-models/date-trades";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type {
  FilledPositionPerson,
  PersonWithAvailability,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import { DateTrades } from "@/components/schedule/date-trades";
import { PickerChoices } from "@/components/schedule/seat-picker";
import { Button } from "@/components/ui/button";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { OptimisticSchedulePerson } from "@/hooks/use-schedule-cache-optimism";
import { ReplayMask } from "@/lib/replay-mask";
import { addWithUndo } from "@/lib/schedule/add-with-undo";
import type { PickerSeat } from "@/lib/schedule/seat-people";
import {
  replaceWithUndo,
  tradeWithUndo,
} from "@/lib/schedule/unschedule-with-undo";

/** The people who could take someone's place, best first, or trade dates; one tap does it. */
export const ReplacePersonDialog = ({
  open,
  onOpenChange,
  person,
  seat,
  onReplace,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Pick<FilledPositionPerson, "name" | "personId"> & {
    /** Null once they declined, so there is nobody to take off. */
    planPersonId: string | null;
  };
  seat: PickerSeat;
  /** Hears who takes the spot, traded or not. */
  onReplace?: (replacement: OptimisticSchedulePerson) => void;
}) => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const [trading, setTrading] = useState(false);
  const { serviceTypeId, planId, dateKey, position } = seat;
  const { personId } = person;
  const dateLabel = (key: string) =>
    formatCalendarDateLabel(new Date(key), orgTimeZone, "monthDay");
  const slot = {
    serviceTypeId,
    planId,
    teamId: position.teamId,
    teamName: position.teamName ?? "",
    positionId: position.id,
    positionName: position.name,
  };
  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setTrading(false);
    }
  };
  const replaced =
    person.planPersonId === null
      ? null
      : {
          planPersonId: person.planPersonId,
          personId: personId ?? undefined,
        };
  const replace = (replacement: PersonWithAvailability) => {
    close(false);
    onReplace?.(replacement);
    const input = { slot, person: replacement };
    if (replaced === null) {
      void addWithUndo(queryClient, input, true);
      return;
    }
    replaceWithUndo(queryClient, { ...input, replaced }, person.name);
  };
  // Only someone still on the plan has a date to give away.
  const ownDate =
    replaced !== null && isNonEmptyString(personId)
      ? { personId, replaced }
      : null;
  const trade = (own: NonNullable<typeof ownDate>, other: DateTrade) => {
    const replacement = {
      id: other.person.personId,
      fullName: other.person.name,
      photoThumbnailUrl: other.person.photoThumbnailUrl,
    };
    close(false);
    onReplace?.(replacement);
    void tradeWithUndo(
      queryClient,
      {
        first: { slot, person: replacement, replaced: own.replaced },
        second: {
          slot: {
            ...slot,
            planId: other.planId,
            positionId: other.position.id,
          },
          person: { id: own.personId, fullName: person.name },
          replaced: {
            planPersonId: other.person.planPersonId,
            personId: other.person.personId,
          },
        },
      },
      { first: dateLabel(dateKey), second: dateLabel(other.dateKey) }
    );
  };
  const name = <ReplayMask>{person.name}</ReplayMask>;
  return (
    <ResponsiveDialog open={open} onOpenChange={close}>
      <ResponsiveDialogContent desktopClassName="sm:max-w-sm">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {trading ? (
              <>
                Trade {name}’s {dateLabel(dateKey)}
              </>
            ) : (
              <>Replace {name}</>
            )}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {trading ? "Both people get a new request." : position.name}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <div className="max-md:px-1 md:-mx-3 md:-mt-3 md:-mb-3">
          {/* The list fills its parent, so this one is only as tall as the list. */}
          <div>
            {trading && ownDate !== null ? (
              <DateTrades
                seat={seat}
                personId={ownDate.personId}
                onChoose={(other) => {
                  trade(ownDate, other);
                }}
              />
            ) : (
              <PickerChoices seat={seat} onChoose={replace} />
            )}
          </div>
          {ownDate === null ? null : (
            <div className="border-border/60 flex flex-col border-t p-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={
                  trading ? "w-full justify-start" : "w-full justify-between"
                }
                onClick={() => {
                  setTrading(!trading);
                }}
              >
                {trading ? (
                  <>
                    <ChevronLeft aria-hidden data-icon="inline-start" />
                    Replace instead
                  </>
                ) : (
                  <>
                    Trade dates
                    <ChevronRight aria-hidden data-icon="inline-end" />
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
