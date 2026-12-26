import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import { monthKeyOf } from "@pcobooster/planning-center-models/my-schedule";
import type { DaySpan } from "@pcobooster/planning-center-models/my-schedule";
import { useQueries } from "@tanstack/react-query";
import { useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { BlockDaysDialog } from "@/components/my-schedule/block-days-dialog";
import { BlockoutEffects } from "@/components/my-schedule/blockout-effects";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { createPeopleDashboardPersonQueryOptions } from "@/hooks/use-people-dashboard-person";
import { useAddPersonBlockout } from "@/hooks/use-person-blockout-mutations";
import { readFailureOf } from "@/lib/load-failure";
import { monthsOfSpan, servicesInMonth } from "@/lib/person-services";
import { ReplayMask } from "@/lib/replay-mask";

/** Reads the months the days fall in, which the page may not be showing. */
const PersonBlockoutEffects = ({
  personId,
  span,
  todayKey,
  orgTimeZone,
}: {
  personId: string;
  span: DaySpan;
  todayKey: string;
  orgTimeZone: string;
}) => {
  const months = useQueries({
    queries: monthsOfSpan(span).map((month) =>
      createPeopleDashboardPersonQueryOptions(
        personId,
        // The page asks for the current month without naming it.
        month === monthKeyOf(todayKey) ? null : month
      )
    ),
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
      spans={[span]}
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
  const addBlockouts = useAddPersonBlockout(person.id);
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
        addBlockouts={addBlockouts}
        renderEffects={(days) => (
          <PersonBlockoutEffects
            personId={person.id}
            span={days}
            todayKey={todayKey}
            orgTimeZone={orgTimeZone}
          />
        )}
        onClose={() => {
          setSpan(null);
        }}
      />
    </>
  );
};
