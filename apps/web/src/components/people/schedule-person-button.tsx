import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarPlus, Check } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Item } from "@/components/ui/item";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useDoubleClickGuard } from "@/hooks/use-double-click-guard";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { PersonBlockoutsQuery } from "@/hooks/use-person-blockouts";
import { useCanSchedule, usePersonOpenings } from "@/hooks/use-person-openings";
import type { PersonOpening } from "@/hooks/use-person-openings";
import { currentDate } from "@/lib/clock";
import { ReplayMask } from "@/lib/replay-mask";
import { planSlotLink } from "@/lib/schedule-navigation";
import {
  assignPersonMutationOptions,
  formatScheduleClientError,
} from "@/lib/schedule/plan-person-writes";

/** Plans whose rosters are read at a time, as the weeks grid does. */
const PLANS_AT_A_TIME = 6;
const SKELETON_ROWS = ["a", "b", "c", "d"];

const OpeningRow = ({
  opening: { plan, position },
  scheduled,
  isNewPress,
  onSchedule,
}: {
  opening: PersonOpening;
  scheduled: boolean;
  /** False for the second half of a double click, by when the row has become a link. */
  isNewPress: () => boolean;
  onSchedule: () => void;
}) => {
  const timeZone = useOrganizationTimeZone();
  const date = formatPlanDate(plan.sortDate, timeZone);
  const label = [date, position.name, plan.serviceTypeName].join(", ");
  const text = (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="font-medium tabular-nums">{date}</span>
      <span className="text-muted-foreground truncate text-xs">
        {position.name} · {plan.serviceTypeName}
      </span>
    </span>
  );
  // Once scheduled, the row opens their spot, where it can be changed.
  return scheduled ? (
    <Item
      size="row"
      render={
        <Link
          {...planSlotLink({
            serviceTypeId: plan.serviceTypeId,
            planId: plan.planId,
            view: "assign",
            teamId: position.teamId,
            positionId: position.id,
          })}
          aria-label={`${label}, scheduled`}
          onClick={(event) => {
            if (!isNewPress()) {
              event.preventDefault();
            }
          }}
        />
      }
    >
      {text}
      <span className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs">
        <Check className="size-3.5" aria-hidden />
        Scheduled
      </span>
    </Item>
  ) : (
    <Item
      size="row"
      render={<button type="button" aria-label={label} />}
      onClick={onSchedule}
    >
      {text}
    </Item>
  );
};

const Openings = ({
  person,
  blockouts,
}: {
  person: PeopleDashboardPerson;
  blockouts: PersonBlockoutsQuery;
}) => {
  const queryClient = useQueryClient();
  const isNewPress = useDoubleClickGuard();
  const now = useMemo(() => currentDate(), []);
  const [planLimit, setPlanLimit] = useState(PLANS_AT_A_TIME);
  // Kept by key: once scheduled, a plan no longer counts as open.
  const [scheduled, setScheduled] = useState<
    ReadonlyMap<string, PersonOpening>
  >(new Map());
  const { openings, loading, failed, hasMorePlans, retry } = usePersonOpenings(
    person,
    { blockouts, planLimit, now }
  );
  const { mutateAsync: assign } = useMutation(
    assignPersonMutationOptions(queryClient)
  );

  const schedule = async (opening: PersonOpening) => {
    const { key, plan, position } = opening;
    setScheduled((current) => new Map([...current, [key, opening]]));
    try {
      await assign({
        slot: {
          serviceTypeId: plan.serviceTypeId,
          planId: plan.planId,
          teamId: position.teamId,
          teamName: position.teamName,
          positionId: position.id,
          positionName: position.name,
        },
        person: {
          id: person.id,
          fullName: person.name,
          photoThumbnailUrl: person.photoThumbnailUrl,
        },
      });
      void queryClient.invalidateQueries({
        queryKey: ["people-dashboard-person", person.id],
      });
    } catch (error) {
      setScheduled(
        (current) => new Map([...current].filter(([other]) => other !== key))
      );
      toast.error(
        error instanceof Error
          ? formatScheduleClientError(error)
          : "Couldn’t schedule them."
      );
    }
  };

  const scheduledPlanIds = new Set(
    [...scheduled.values()].map(({ plan }) => plan.planId)
  );
  const rows = [
    ...scheduled.values(),
    ...openings.filter(({ plan }) => !scheduledPlanIds.has(plan.planId)),
  ].toSorted((a, b) => a.plan.sortDate.getTime() - b.plan.sortDate.getTime());

  return (
    <div className="flex flex-col gap-0.5">
      {rows.map((opening) => (
        <OpeningRow
          key={opening.key}
          opening={opening}
          scheduled={scheduled.has(opening.key)}
          isNewPress={isNewPress}
          onSchedule={() => {
            if (isNewPress()) {
              void schedule(opening);
            }
          }}
        />
      ))}
      {loading
        ? SKELETON_ROWS.slice(rows.length).map((row) => (
            <div
              key={row}
              className="flex min-h-10 flex-col justify-center gap-1.5 px-1.5"
            >
              <Skeleton variant="text" className="h-3.5 w-32" />
              <Skeleton variant="text" className="h-3 w-24" />
            </div>
          ))
        : null}
      {failed ? (
        <div className="text-muted-foreground flex items-center justify-between gap-3 px-1.5 py-2 text-sm">
          Couldn&apos;t load every plan.
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : null}
      {rows.length === 0 && !loading && !failed ? (
        <p className="text-muted-foreground px-1.5 py-2 text-sm">
          No open positions they can fill
        </p>
      ) : null}
      {hasMorePlans && !loading ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start md:-ml-1.5"
          onClick={() => {
            setPlanLimit((current) => current + PLANS_AT_A_TIME);
          }}
        >
          Check later plans
        </Button>
      ) : null}
    </div>
  );
};

/** Puts someone on plans with an open position they fill, on days they are free. */
export const SchedulePersonButton = ({
  person,
  blockouts,
  size = "sm",
  className,
}: {
  person: PeopleDashboardPerson;
  blockouts: PersonBlockoutsQuery;
  size?: "sm" | "default";
  className: string;
}) => {
  const canSchedule = useCanSchedule();
  const [open, setOpen] = useState(false);
  return canSchedule ? (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        render={<Button type="button" size={size} className={className} />}
      >
        <CalendarPlus aria-hidden />
        Schedule
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent align="end" className="w-80">
        <div className="md:px-3 md:pt-3">
          <ResponsivePopoverHeader>
            <ResponsivePopoverTitle>
              Schedule <ReplayMask>{person.name}</ReplayMask>
            </ResponsivePopoverTitle>
          </ResponsivePopoverHeader>
        </div>
        <div className="max-h-80 overflow-y-auto overscroll-contain p-1.5 max-md:max-h-none">
          <Openings person={person} blockouts={blockouts} />
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  ) : null;
};
