import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { DateTrade } from "@pcobooster/planning-center-models/date-trades";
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
import { useDateTrades } from "@/hooks/use-date-trades";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { ReplayMask } from "@/lib/replay-mask";
import type { PickerSeat } from "@/lib/schedule/seat-people";

/** The people who could trade dates with someone, soonest first, each with the date they give. */
export const DateTrades = ({
  seat,
  personId,
  onChoose,
}: {
  seat: PickerSeat;
  personId: string;
  onChoose: (trade: DateTrade) => void;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const touchScreen = useMediaQuery("(pointer: coarse)");
  const { trades, error, isRetrying, retry } = useDateTrades(seat, personId);
  if (trades === undefined) {
    return error === null ? (
      <SeatChoicesSkeleton />
    ) : (
      <LoadErrorAlert
        title="Couldn’t load who could trade"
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
        <CommandEmpty>No one to trade with in the next six weeks</CommandEmpty>
        <CommandGroup>
          {trades.map((trade) => {
            const { person } = trade;
            return (
              <CommandItem
                key={person.planPersonId}
                // The value is written to the page unmasked, so names go in the keywords.
                value={person.planPersonId}
                keywords={[person.name]}
                onSelect={() => {
                  onChoose(trade);
                }}
              >
                <Avatar className="shrink-0 max-[19rem]:hidden">
                  <AvatarImage
                    src={person.photoThumbnailUrl ?? undefined}
                    alt=""
                  />
                  <AvatarFallback>{getInitials(person.name)}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 truncate">
                  <ReplayMask>{person.name}</ReplayMask>
                </span>
                <span className="text-muted-foreground shrink-0 tabular-nums">
                  {formatCalendarDateLabel(
                    new Date(trade.dateKey),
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
