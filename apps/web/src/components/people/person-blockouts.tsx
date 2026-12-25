import {
  describeBlockoutDates,
  isAwayNow,
  upcomingBlockouts,
} from "@pcobooster/planning-center-models/blockouts";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { PersonBlockoutsQuery } from "@/hooks/use-person-blockouts";
import { currentDate } from "@/lib/clock";
import { ReplayMask } from "@/lib/replay-mask";

/** Dates they can't serve, soonest first; a repeating blockout is one row. */
export const PersonBlockouts = ({
  query,
  orgTimeZone,
  todayKey,
}: {
  query: PersonBlockoutsQuery;
  orgTimeZone: string;
  todayKey: string;
}) => {
  if (query.data === undefined) {
    return query.isError ? (
      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm"
        aria-live="polite"
      >
        <span className="text-muted-foreground">Couldn’t load blockouts.</span>
        <Button
          variant="outline"
          size="xs"
          disabled={query.isFetching}
          onClick={() => {
            void query.refetch();
          }}
        >
          Try again
        </Button>
      </div>
    ) : (
      <Skeleton variant="control" className="h-9" />
    );
  }
  const rows = upcomingBlockouts(query.data);
  if (rows.length === 0) {
    return <p className="text-muted-foreground text-sm">None coming up.</p>;
  }
  return (
    <ul className="flex flex-col gap-3 text-sm">
      {rows.map(({ blockout, laterDates }) => (
        <li key={blockout.id}>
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
            {describeBlockoutDates(blockout, orgTimeZone, todayKey)}
            {laterDates === 0 ? null : `, then ${laterDates} more`}
          </span>
        </li>
      ))}
    </ul>
  );
};
