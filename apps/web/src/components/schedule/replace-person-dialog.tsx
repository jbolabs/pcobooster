import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type {
  FilledPositionPerson,
  PersonWithAvailability,
} from "@pcobooster/planning-center-models/types";
import { ChevronLeft, ChevronRight } from "@pcobooster/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";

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
import { changeDate, takesOver } from "@/lib/schedule/change-date";
import type { PickerSeat } from "@/lib/schedule/seat-people";
import { replaceWithUndo } from "@/lib/schedule/unschedule-with-undo";

type Leaving = Pick<FilledPositionPerson, "name" | "personId"> & {
  /** Null once they declined, so there is nobody to take off. */
  planPersonId: string | null;
};

const Choices = ({
  person,
  seat,
  changing,
  onChangingChange,
  onClose,
  onReplace,
}: {
  person: Leaving;
  seat: PickerSeat;
  /** Whether it offers other dates in place of other people. */
  changing: boolean;
  onChangingChange: (changing: boolean) => void;
  onClose: () => void;
  onReplace?: (replacement: OptimisticSchedulePerson) => void;
}) => {
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const { serviceTypeId, planId, dateKey, position } = seat;
  const { personId } = person;
  const slot = {
    serviceTypeId,
    planId,
    teamId: position.teamId,
    teamName: position.teamName ?? "",
    positionId: position.id,
    positionName: position.name,
  };
  const replaced =
    person.planPersonId === null
      ? null
      : {
          planPersonId: person.planPersonId,
          personId: personId ?? undefined,
        };
  const replace = (replacement: PersonWithAvailability) => {
    onClose();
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
    person.planPersonId !== null && isNonEmptyString(personId)
      ? {
          serviceTypeId,
          planId,
          dateKey,
          position,
          person: {
            personId,
            planPersonId: person.planPersonId,
            name: person.name,
          },
        }
      : null;
  return (
    <div className="max-md:px-1 md:-mx-3 md:-mt-3 md:-mb-3">
      {/* The list fills its parent, so this one is only as tall as the list. */}
      <div>
        {changing && ownDate !== null ? (
          <DateChanges
            seat={seat}
            personId={ownDate.person.personId}
            onChoose={(other) => {
              onClose();
              const replacement = takesOver(other);
              if (replacement !== null) {
                onReplace?.(replacement);
              }
              void changeDate(queryClient, ownDate, other, orgTimeZone);
            }}
          />
        ) : (
          <PickerChoices seat={seat} onChoose={replace} />
        )}
      </div>
      {ownDate === null ? null : (
        <div className="border-hairline flex flex-col border-t p-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={
              changing ? "w-full justify-start" : "w-full justify-between"
            }
            onClick={() => {
              onChangingChange(!changing);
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
  );
};

/** The people who could take someone's place, best first, or another date for them; one tap does it. */
export const ReplacePersonDialog = ({
  open,
  onOpenChange,
  person,
  seat,
  positionName,
  children,
  onReplace,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Leaving;
  /** Null while the page is still finding it. */
  seat: PickerSeat | null;
  /** The position's name, where it is known before the seat is. */
  positionName?: string;
  /** Shown in place of the people until there is a seat. */
  children?: ReactNode;
  /** Hears who takes the spot, if anyone does. */
  onReplace?: (replacement: OptimisticSchedulePerson) => void;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const [changing, setChanging] = useState(false);
  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setChanging(false);
    }
  };
  const name = <ReplayMask>{person.name}</ReplayMask>;
  return (
    <ResponsiveDialog open={open} onOpenChange={close}>
      <ResponsiveDialogContent desktopClassName="sm:max-w-sm">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {changing && seat !== null ? (
              <>
                Change {name}’s{" "}
                {formatCalendarDateLabel(
                  new Date(seat.dateKey),
                  orgTimeZone,
                  "monthDay"
                )}
              </>
            ) : (
              <>Replace {name}</>
            )}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {changing
              ? "Everyone who moves gets a new request."
              : (positionName ?? seat?.position.name)}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        {seat === null ? (
          children
        ) : (
          <Choices
            person={person}
            seat={seat}
            changing={changing}
            onChangingChange={setChanging}
            onClose={() => {
              close(false);
            }}
            onReplace={onReplace}
          />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
