import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import {
  mutationOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { OptimisticSchedulePerson } from "@/hooks/use-schedule-cache-optimism";
import { inTurn } from "@/lib/in-turn";
import { listNames } from "@/lib/list-names";
import { REMOVAL_UNDO_WINDOW_MS } from "@/lib/schedule/held-removals";
import {
  assignPersonMutationOptions,
  removePlanPersonMutationOptions,
} from "@/lib/schedule/plan-person-writes";

/** An open position on one plan. */
export interface OpenWeek {
  readonly planId: string;
  /** The plan's sort instant as an ISO string. */
  readonly dateKey: string;
  readonly position: TeamPosition;
}

interface ScheduledWeek {
  readonly week: OpenWeek;
  readonly planPersonId: string;
}

const scheduleWeeksMutation = (
  queryClient: QueryClient,
  serviceTypeId: string,
  timeZone: string
) => {
  const mutations = queryClient.getMutationCache();
  const daysOf = (weeks: readonly OpenWeek[]) =>
    listNames(
      weeks.map(({ dateKey }) =>
        formatCalendarDateLabel(new Date(dateKey), timeZone, "monthDay")
      )
    );
  const takeOff = async (
    personId: string,
    scheduled: readonly ScheduledWeek[]
  ) => {
    const { failed } = await inTurn(
      scheduled,
      async ({ week, planPersonId }) => {
        await mutations
          .build(queryClient, removePlanPersonMutationOptions(queryClient))
          .execute({
            planPersonId,
            context: { serviceTypeId, planId: week.planId, personId },
          });
      }
    );
    if (failed.length > 0) {
      toast.error(`Couldn’t undo ${daysOf(failed.map(({ week }) => week))}.`);
    }
  };
  return mutationOptions({
    mutationFn: async ({
      person,
      weeks,
    }: {
      person: OptimisticSchedulePerson;
      weeks: readonly OpenWeek[];
    }) =>
      await inTurn(weeks, async ({ planId, position }) => {
        const { data } = await mutations
          .build(queryClient, assignPersonMutationOptions(queryClient))
          .execute({
            slot: {
              serviceTypeId,
              planId,
              teamId: position.teamId,
              teamName: position.teamName,
              positionId: position.id,
              positionName: position.name,
            },
            person,
          });
        return data.id;
      }),
    onSuccess: ({ done, failed }, { person }) => {
      if (done.length === 0) {
        toast.error(`Couldn’t schedule them on ${daysOf(failed)}.`);
        return;
      }
      // One message, so a plan that refused doesn't cover the Undo for the rest.
      const plans = done.length === 1 ? "1 plan" : `${done.length} plans`;
      const show = failed.length === 0 ? toast : toast.error;
      show(
        failed.length === 0
          ? `Scheduled on ${plans}`
          : `Scheduled on ${plans}, but not on ${daysOf(failed)}`,
        {
          duration: REMOVAL_UNDO_WINDOW_MS,
          action: {
            label: "Undo",
            onClick: () => {
              void takeOff(
                person.id,
                done.map(({ entry, result }) => ({
                  week: entry,
                  planPersonId: result,
                }))
              );
            },
          },
        }
      );
    },
  });
};

/** Puts one person on several plans, one at a time, with one Undo for all of them. */
export const useScheduleWeeks = (serviceTypeId: string) =>
  useMutation(
    scheduleWeeksMutation(
      useQueryClient(),
      serviceTypeId,
      useOrganizationTimeZone()
    )
  );
