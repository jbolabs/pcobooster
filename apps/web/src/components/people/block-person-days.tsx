import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  blockoutEffects,
  monthKeyOf,
} from "@pcobooster/planning-center-models/my-schedule";
import type { DaySpan } from "@pcobooster/planning-center-models/my-schedule";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { BlockDaysDialog } from "@/components/my-schedule/block-days-dialog";
import { BlockoutEffects } from "@/components/my-schedule/blockout-effects";
import { FillInDialog } from "@/components/people/fill-in-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { createPeopleDashboardPersonQueryOptions } from "@/hooks/use-people-dashboard-person";
import { useAddPersonBlockout } from "@/hooks/use-person-blockout-mutations";
import { usePersonBlockouts } from "@/hooks/use-person-blockouts";
import { readFailureOf } from "@/lib/load-failure";
import { monthsOfSpan, servicesInMonth } from "@/lib/person-services";
import type { PersonService } from "@/lib/person-services";
import { ReplayMask } from "@/lib/replay-mask";

const personMonthsQueryOptions = (
  personId: string,
  spans: readonly DaySpan[],
  todayKey: string
) =>
  [...new Set(spans.flatMap(monthsOfSpan))].map((month) =>
    createPeopleDashboardPersonQueryOptions(
      personId,
      // The page asks for the current month without naming it.
      month === monthKeyOf(todayKey) ? null : month
    )
  );

/** Reads the months the days fall in, which the page may not be showing. */
const PersonBlockoutEffects = ({
  personId,
  spans,
  todayKey,
  orgTimeZone,
}: {
  personId: string;
  spans: readonly DaySpan[];
  todayKey: string;
  orgTimeZone: string;
}) => {
  const months = useQueries({
    queries: personMonthsQueryOptions(personId, spans, todayKey),
  });
  const failure = readFailureOf(months);
  if (failure !== null) {
    return (
      <InlineRetry label="Couldn’t check their schedule." failure={failure} />
    );
  }
  if (months.some(({ data }) => data === undefined)) {
    return <Skeleton variant="text" className="h-4 w-40" />;
  }
  return (
    <BlockoutEffects
      who="They"
      spans={spans}
      entries={months.flatMap(({ data }) =>
        data === undefined
          ? []
          : servicesInMonth(data.month, data.person.monthDays, orgTimeZone)
      )}
      orgTimeZone={orgTimeZone}
    />
  );
};

/** Blocks days for someone who told their leader instead of Planning Center. */
export const BlockPersonDays = ({
  person,
  todayKey,
  orgTimeZone,
}: {
  person: PeopleDashboardPerson;
  todayKey: string;
  orgTimeZone: string;
}) => {
  const [span, setSpan] = useState<DaySpan | null>(null);
  const [missed, setMissed] = useState<readonly PersonService[] | null>(null);
  const queryClient = useQueryClient();
  const addBlockouts = useAddPersonBlockout(person.id);
  const { data: blockouts = [] } = usePersonBlockouts(person.id);
  const blocked = blockouts.map(({ startsAt, endsAt, timeZone }) => ({
    startDay: formatCalendarDayInTimeZone(startsAt, timeZone ?? orgTimeZone),
    // One that ends at midnight ends on the day before.
    endDay: formatCalendarDayInTimeZone(
      new Date(endsAt.getTime() - 1),
      timeZone ?? orgTimeZone
    ),
  }));
  // From the schedule as it was before the days were blocked, when the window has read it.
  const askWhoFillsIn = async (spans: readonly DaySpan[]) => {
    try {
      const months = await Promise.all(
        personMonthsQueryOptions(person.id, spans, todayKey).map(
          async (options) =>
            await queryClient.query({ ...options, staleTime: "static" })
        )
      );
      const services = months.flatMap(({ month, person: { monthDays } }) =>
        servicesInMonth(month, monthDays, orgTimeZone)
      );
      const left = spans.flatMap((days) => {
        const { declined, kept } = blockoutEffects(days, services, orgTimeZone);
        return [...declined, ...kept];
      });
      if (left.length > 0) {
        setMissed(left);
      }
    } catch {
      // The days are saved, and the page itself says when it can’t read their schedule.
    }
  };
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          // Most often it’s the next service they can’t make.
          const day = person.rhythm.nextServingOn ?? todayKey;
          setSpan({ startDay: day, endDay: day });
        }}
      >
        Block days
      </Button>
      <BlockDaysDialog
        span={span}
        heading={
          <>
            Block days for <ReplayMask>{person.name}</ReplayMask>
          </>
        }
        reasonPlaceholder="Optional, their leaders see it"
        todayKey={todayKey}
        blocked={blocked}
        addBlockouts={addBlockouts}
        renderEffects={(spans) => (
          <PersonBlockoutEffects
            personId={person.id}
            spans={spans}
            todayKey={todayKey}
            orgTimeZone={orgTimeZone}
          />
        )}
        onBlocked={(spans) => {
          void askWhoFillsIn(spans);
        }}
        onClose={() => {
          setSpan(null);
        }}
      />
      <FillInDialog
        person={person}
        services={missed}
        onClose={() => {
          setMissed(null);
        }}
      />
    </>
  );
};
