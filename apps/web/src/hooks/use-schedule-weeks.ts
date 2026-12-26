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
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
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

/** Someone's place on one plan. */
export interface TakenWeek {
  readonly planId: string;
  readonly dateKey: string;
  readonly planPersonId: string;
}

const plansLabel = (count: number): string =>
  count === 1 ? "1 plan" : `${count} plans`;

const savedLabel = (on: number, off: number): string => {
  if (off === 0) {
    return `Scheduled on ${plansLabel(on)}`;
  }
  return on === 0
    ? `Taken off ${plansLabel(off)}`
    : `Scheduled on ${plansLabel(on)} and taken off ${off}`;
};

const scheduleWeeksMutation = (
  queryClient: QueryClient,
  serviceTypeId: string,
  timeZone: string
) => {
  const mutations = queryClient.getMutationCache();
  const daysOf = (weeks: readonly { readonly dateKey: string }[]) =>
    listNames(
      weeks.map(({ dateKey }) =>
        formatCalendarDateLabel(new Date(dateKey), timeZone, "monthDay")
      )
    );
  const takeOff = async (
    personId: string,
    { planId, planPersonId }: TakenWeek,
    undone?: Promise<boolean>
  ) => {
    await mutations
      .build(queryClient, removePlanPersonMutationOptions(queryClient, undone))
      .execute({ planPersonId, context: { serviceTypeId, planId, personId } });
  };
  const undoAdded = async (personId: string, added: readonly TakenWeek[]) => {
    const { failed } = await inTurn(added, async (week) => {
      await takeOff(personId, week);
    });
    if (failed.length > 0) {
      toast.error(`Couldn’t undo ${daysOf(failed)}.`);
    }
  };
  /** They leave the screen now, and Planning Center once Undo is gone, like anyone taken off. */
  const holdLeft = async (
    personId: string,
    left: readonly TakenWeek[],
    undone: Promise<boolean>
  ) => {
    const results = await Promise.allSettled(
      left.map(async (week) => {
        await takeOff(personId, week, undone);
      })
    );
    const failed = left.filter(
      (_week, index) => results[index]?.status === "rejected"
    );
    if (failed.length > 0) {
      toast.error(`Couldn’t take them off ${daysOf(failed)}.`);
    }
  };
  return mutationOptions({
    mutationFn: async ({
      person,
      added,
    }: {
      person: OptimisticSchedulePerson;
      /** The weeks to put them on. */
      added: readonly OpenWeek[];
      /** The weeks to take them off. */
      left: readonly TakenWeek[];
    }) =>
      await inTurn(added, async ({ planId, position }) => {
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
    onSuccess: ({ done, failed }, { person, left }) => {
      if (done.length === 0 && left.length === 0) {
        toast.error(`Couldn’t schedule them on ${daysOf(failed)}.`);
        return;
      }
      const onPlan = done.map(({ entry, result }) => ({
        ...entry,
        planPersonId: result,
      }));
      const saved = savedLabel(onPlan.length, left.length);
      // One message, so a plan that refused doesn't cover the Undo for the rest.
      const message =
        failed.length === 0
          ? saved
          : `${saved}, but not scheduled on ${daysOf(failed)}`;
      holdWithUndo(
        `weeks:${person.id}:${Date.now()}`,
        message,
        async (undone) => {
          await holdLeft(person.id, left, undone);
          if (await undone) {
            await undoAdded(person.id, onPlan);
          }
        }
      );
    },
  });
};

/** Puts one person on several plans and takes them off others, with one Undo for all of it. */
export const useScheduleWeeks = (serviceTypeId: string) =>
  useMutation(
    scheduleWeeksMutation(
      useQueryClient(),
      serviceTypeId,
      useOrganizationTimeZone()
    )
  );
