import type { PeopleDashboardPersonDetail } from "@pcobooster/contracts/http/people-schemas";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { useQueries } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useCallback } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { personMonthsQueryOptions } from "@/hooks/use-people-dashboard-person";
import { servicesInMonth, servingElsewhere } from "@/lib/person-services";

const currentDate = () => new Date();

interface ServingElsewhere {
  /** The other service types they serve in that day. */
  readonly namesOn: (instant: string) => readonly string[];
  readonly queries: readonly UseQueryResult<PeopleDashboardPersonDetail>[];
}

/** Where else someone serves on these days: a request or two for each month. */
export const useServingElsewhere = ({
  personId,
  serviceTypeId,
  instants,
  enabled,
}: {
  personId: string;
  serviceTypeId: string;
  /** Instants on the days to look at. */
  instants: readonly string[];
  enabled: boolean;
}): ServingElsewhere => {
  const orgTimeZone = useOrganizationTimeZone();
  const combine = useCallback(
    (
      queries: UseQueryResult<PeopleDashboardPersonDetail>[]
    ): ServingElsewhere => {
      const namesByDay = servingElsewhere(
        queries.flatMap(({ data }) =>
          data === undefined
            ? []
            : servicesInMonth(data.month, data.person.monthDays, orgTimeZone)
        ),
        serviceTypeId,
        orgTimeZone
      );
      return {
        namesOn: (instant) =>
          namesByDay.get(
            formatCalendarDayInTimeZone(new Date(instant), orgTimeZone)
          ) ?? [],
        queries,
      };
    },
    [orgTimeZone, serviceTypeId]
  );
  return useQueries({
    queries: enabled
      ? personMonthsQueryOptions(
          personId,
          instants.map((instant) => {
            const day = formatCalendarDayInTimeZone(
              new Date(instant),
              orgTimeZone
            );
            return { startDay: day, endDay: day };
          }),
          formatCalendarDayInTimeZone(currentDate(), orgTimeZone)
        )
      : [],
    combine,
  });
};
