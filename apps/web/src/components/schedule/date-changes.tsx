import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { DateChange } from "@pcobooster/planning-center-models/date-changes";
import { getInitials } from "@pcobooster/planning-center-models/initials";

import { LoadErrorAlert } from "@/components/load-error";
import { SeatChoicesSkeleton } from "@/components/schedule/seat-choices";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useDateChanges } from "@/hooks/use-date-changes";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { ReplayMask } from "@/lib/replay-mask";
import type { PickerSeat } from "@/lib/schedule/seat-people";

/** The dates someone could have instead of theirs, soonest first: a trade or an open spot each. */
export const DateChanges = ({
  seat,
  personId,
  onChoose,
}: {
  seat: PickerSeat;
  personId: string;
  onChoose: (change: DateChange) => void;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const touchScreen = useMediaQuery("(pointer: coarse)");
  const { changes, error, isRetrying, retry } = useDateChanges(seat, personId);
  if (changes === undefined) {
    return error === null ? (
      <SeatChoicesSkeleton />
    ) : (
      <LoadErrorAlert
        title="Couldn’t load other dates"
        error={error}
        retrying={isRetrying}
        onRetry={retry}
      />
    );
  }
  return (
    <Command>
      <CommandInput placeholder="Search people" autoFocus={!touchScreen} />
      <CommandList>
        <CommandEmpty>No other date in the next six weeks</CommandEmpty>
        <CommandGroup>
          {changes.map((change) => {
            const { person } = change;
            const key =
              person?.planPersonId ??
              `open:${change.planId}:${change.position.id}`;
            return (
              <CommandItem
                key={key}
                // The value is written to the page unmasked, so names go in the keywords.
                value={key}
                keywords={[person?.name ?? "Open"]}
                onSelect={() => {
                  onChoose(change);
                }}
              >
                {person === null ? (
                  <>
                    <span
                      aria-hidden
                      className="border-status-declined/50 size-8 shrink-0 rounded-full border border-dashed max-[19rem]:hidden"
                    />
                    <span className="text-status-declined flex-1">Open</span>
                  </>
                ) : (
                  <>
                    <Avatar className="shrink-0 max-[19rem]:hidden">
                      <AvatarImage
                        src={person.photoThumbnailUrl ?? undefined}
                        alt=""
                      />
                      <AvatarFallback>
                        {getInitials(person.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1 truncate">
                      Trade with <ReplayMask>{person.name}</ReplayMask>
                    </span>
                  </>
                )}
                <span className="text-muted-foreground shrink-0 tabular-nums">
                  {formatCalendarDateLabel(
                    new Date(change.dateKey),
                    orgTimeZone,
                    "weekdayMonthDay"
                  )}
                </span>
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  );
};
