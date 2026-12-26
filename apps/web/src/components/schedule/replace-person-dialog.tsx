import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { DateChange } from "@pcobooster/planning-center-models/date-changes";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type {
  FilledPositionPerson,
  PersonWithAvailability,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import { DateChanges } from "@/components/schedule/date-changes";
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
  changeDateWithUndo,
  replaceWithUndo,
  tradeWithUndo,
} from "@/lib/schedule/unschedule-with-undo";

/** The people who could take someone's place, best first, or another date for them; one tap does it. */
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
  /** Hears who takes the spot, if anyone does. */
  onReplace?: (replacement: OptimisticSchedulePerson) => void;
}) => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const [changing, setChanging] = useState(false);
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
      setChanging(false);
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
  const changeDate = (own: NonNullable<typeof ownDate>, other: DateChange) => {
    const otherSlot = {
      ...slot,
      planId: other.planId,
      positionId: other.position.id,
    };
    const themselves = { id: own.personId, fullName: person.name };
    const dates = {
      first: dateLabel(dateKey),
      second: dateLabel(other.dateKey),
    };
    if (other.person === null) {
      close(false);
      void changeDateWithUndo(
        queryClient,
        {
          slot: otherSlot,
          person: themselves,
          left: { planId, planPersonId: own.replaced.planPersonId },
        },
        dates
      );
      return;
    }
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
          slot: otherSlot,
          person: themselves,
          replaced: {
            planPersonId: other.person.planPersonId,
            personId: other.person.personId,
          },
        },
      },
      dates
    );
  };
  const name = <ReplayMask>{person.name}</ReplayMask>;
  return (
    <ResponsiveDialog open={open} onOpenChange={close}>
      <ResponsiveDialogContent desktopClassName="sm:max-w-sm">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {changing ? (
              <>
                Change {name}’s {dateLabel(dateKey)}
              </>
            ) : (
              <>Replace {name}</>
            )}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {changing
              ? "Everyone who moves gets a new request."
              : position.name}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <div className="max-md:px-1 md:-mx-3 md:-mt-3 md:-mb-3">
          {/* The list fills its parent, so this one is only as tall as the list. */}
          <div>
            {changing && ownDate !== null ? (
              <DateChanges
                seat={seat}
                personId={ownDate.personId}
                onChoose={(other) => {
                  changeDate(ownDate, other);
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
                  changing ? "w-full justify-start" : "w-full justify-between"
                }
                onClick={() => {
                  setChanging(!changing);
                }}
              >
                {changing ? (
                  <>
                    <ChevronLeft aria-hidden data-icon="inline-start" />
                    Replace instead
                  </>
                ) : (
                  <>
                    Change date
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
