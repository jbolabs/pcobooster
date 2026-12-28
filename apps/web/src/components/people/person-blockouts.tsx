import {
  describeBlockoutDates,
  isAwayNow,
  upcomingBlockouts,
} from "@pcobooster/planning-center-models/blockouts";

import { InlineRetry } from "@/components/inline-retry";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useUnblockPersonWithUndo } from "@/hooks/use-person-blockout-mutations";
import type { PersonBlockoutsQuery } from "@/hooks/use-person-blockouts";
import { currentDate } from "@/lib/clock";
import { readFailureOf } from "@/lib/load-failure";
import { ReplayMask } from "@/lib/replay-mask";

/** Dates they can't serve, soonest first; a repeating blockout is one row. */
export const PersonBlockouts = ({
  personId,
  canUnblock,
  query,
  orgTimeZone,
  todayKey,
}: {
  personId: string;
  canUnblock: boolean;
  query: PersonBlockoutsQuery;
  orgTimeZone: string;
  todayKey: string;
}) => {
  const unblock = useUnblockPersonWithUndo(personId);
  const failure = readFailureOf([query]);
  if (failure !== null) {
    return <InlineRetry label="Couldn’t load blockouts." failure={failure} />;
  }
  if (query.data === undefined) {
    return <Skeleton variant="control" className="h-9" />;
  }
  const rows = upcomingBlockouts(query.data);
  if (rows.length === 0) {
    return <p className="text-muted-foreground text-sm">None coming up.</p>;
  }
  return (
    <ul className="flex flex-col gap-3 text-sm">
      {rows.map(({ blockout, laterDates }) => {
        const days = describeBlockoutDates(blockout, orgTimeZone, todayKey);
        return (
          <li key={blockout.id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 font-medium break-words">
                  {blockout.reason === "" ? (
                    "Blocked out"
                  ) : (
                    <ReplayMask>{blockout.reason}</ReplayMask>
                  )}
                </span>
                {isAwayNow(blockout, currentDate()) ? (
                  <span className="text-status-declined shrink-0 text-xs font-medium">
                    Away now
                  </span>
                ) : null}
              </span>
              <span className="text-muted-foreground block tabular-nums">
                {days}
                {laterDates === 0 ? null : `, then ${laterDates} more`}
              </span>
            </span>
            {/* Planning Center asks which repeats to remove, so those are edited there. */}
            {canUnblock && (blockout.repeatingBlockoutId ?? null) === null ? (
              <Button
                variant="ghost"
                size="sm"
                className="-mr-2 pointer-coarse:mr-0"
                aria-label={`Unblock ${days}`}
                onClick={() => {
                  unblock(blockout, days);
                }}
              >
                Unblock
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
};
