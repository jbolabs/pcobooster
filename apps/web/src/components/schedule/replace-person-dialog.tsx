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
import { ReplayMask } from "@/lib/replay-mask";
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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Pick<FilledPositionPerson, "name" | "personId" | "planPersonId">;
  seat: PickerSeat;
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
  const replaced = {
    planPersonId: person.planPersonId,
    personId: personId ?? undefined,
  };
  const replace = (replacement: PersonWithAvailability) => {
    close(false);
    replaceWithUndo(
      queryClient,
      { slot, person: replacement, replaced },
      person.name
    );
  };
  const trade = (own: string, other: DateTrade) => {
    close(false);
    void tradeWithUndo(
      queryClient,
      {
        first: {
          slot,
          person: {
            id: other.person.personId,
            fullName: other.person.name,
            photoThumbnailUrl: other.person.photoThumbnailUrl,
          },
          replaced,
        },
        second: {
          slot: {
            ...slot,
            planId: other.planId,
            positionId: other.position.id,
          },
          person: { id: own, fullName: person.name },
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
            {trading && isNonEmptyString(personId) ? (
              <DateTrades
                seat={seat}
                personId={personId}
                onChoose={(other) => {
                  trade(personId, other);
                }}
              />
            ) : (
              <PickerChoices seat={seat} onChoose={replace} />
            )}
          </div>
          {isNonEmptyString(personId) ? (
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
          ) : null}
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
