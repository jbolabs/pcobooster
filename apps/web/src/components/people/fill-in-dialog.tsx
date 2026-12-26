import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import {
  ALL_PLAN_CONTROLS,
  planControls,
} from "@pcobooster/planning-center-models/access";
import { formatNearbyDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { useQueries } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { ReplacePersonDialog } from "@/components/schedule/replace-person-dialog";
import { Button } from "@/components/ui/button";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanningCenterAccess } from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { useUpcomingPlans } from "@/hooks/use-upcoming-plans";
import { currentDate } from "@/lib/clock";
import { isWaiting } from "@/lib/is-waiting";
import { readFailureOf } from "@/lib/load-failure";
import { spotsOf } from "@/lib/person-services";
import type { LeftSpot, PersonService } from "@/lib/person-services";
import { ReplayMask } from "@/lib/replay-mask";
import { canReplaceOn } from "@/lib/schedule/upcoming";

const NO_SERVICE_TYPES: ServiceType[] = [];

interface Replacement {
  readonly id: string;
  readonly fullName: string;
}

interface SpotRow extends LeftSpot {
  readonly key: string;
  readonly plan: ServicePlanRow;
}

interface ShownSpot {
  readonly row: SpotRow;
  /** Who was put in their place; undefined while nobody is. */
  readonly name: string | undefined;
}

/** The spots someone leaves on these services, by plan date. */
const useLeftSpots = (
  personId: string,
  services: readonly PersonService[],
  now: Date
) => {
  const { data: serviceTypes = NO_SERVICE_TYPES } = useServiceTypes();
  const serviceTypeIds = new Set(
    services.map(({ serviceTypeId }) => serviceTypeId)
  );
  const planIds = new Set(services.map(({ planId }) => planId));
  const upcoming = useUpcomingPlans(
    serviceTypes.filter(({ id }) => serviceTypeIds.has(id)),
    { enabled: true, now }
  );
  const plans = upcoming.plans.filter(({ planId }) => planIds.has(planId));
  const rosters = useQueries({
    queries: plans.map(({ serviceTypeId, planId, seriesId }) =>
      createTeamPositionsQueryOptions(serviceTypeId, planId, seriesId)
    ),
  });
  return {
    /** Whether someone has the spot now, by its key. */
    isOn: (key: string, otherPersonId: string): boolean =>
      plans.some((plan, index) =>
        (rosters[index]?.data ?? [])
          .flatMap(({ positions }) => positions)
          .some(
            ({ id, filledPeople = [] }) =>
              `${plan.planId}:${id}` === key &&
              filledPeople.some((filled) => filled.personId === otherPersonId)
          )
      ),
    rows: plans.flatMap((plan, index): SpotRow[] =>
      spotsOf(rosters[index]?.data ?? [], personId).map((spot) => ({
        ...spot,
        key: `${plan.planId}:${spot.position.id}`,
        plan,
      }))
    ),
    loading: upcoming.loading || rosters.some(isWaiting),
    failure: upcoming.failure ?? readFailureOf(rosters),
  };
};

const SpotItem = ({
  row: { plan, position, planPersonId },
  person,
  replacedBy,
  now,
  onReplace,
}: {
  row: SpotRow;
  person: PeopleDashboardPerson;
  /** Who was put in their place; undefined while it is still theirs. */
  replacedBy: string | undefined;
  now: Date;
  onReplace: (replacement: Replacement) => void;
}) => {
  const timeZone = useOrganizationTimeZone();
  const { snapshot, demo } = usePlanningCenterAccess();
  const [replacing, setReplacing] = useState(false);
  const controls =
    snapshot === null || demo
      ? ALL_PLAN_CONTROLS
      : planControls(snapshot, plan.serviceTypeId);
  const seat = {
    serviceTypeId: plan.serviceTypeId,
    planId: plan.planId,
    dateKey: plan.sortDate.toISOString(),
    position,
  };
  const date = formatNearbyDateLabel(
    plan.sortDate,
    now,
    timeZone,
    "weekdayMonthDay",
    "weekdayMonthDayYear"
  );
  return (
    <li className="flex min-h-11 items-center gap-3 py-2 text-sm">
      <span className="min-w-0 flex-1">
        <span className="block font-medium tabular-nums">{date}</span>
        <span className="text-muted-foreground block">
          {position.name} · {plan.serviceTypeName}
        </span>
      </span>
      {replacedBy === undefined ? null : (
        <span className="min-w-0 truncate">
          <ReplayMask>{replacedBy}</ReplayMask>
        </span>
      )}
      {replacedBy === undefined &&
      controls.canScheduleTeam(position.teamId) &&
      canReplaceOn(seat) ? (
        <Button
          variant="outline"
          size="sm"
          aria-label={`Replace on ${date}, ${position.name}, ${plan.serviceTypeName}`}
          onClick={() => {
            setReplacing(true);
          }}
        >
          Replace
        </Button>
      ) : null}
      <ReplacePersonDialog
        open={replacing}
        onOpenChange={setReplacing}
        person={{ name: person.name, personId: person.id, planPersonId }}
        seat={seat}
        onReplace={onReplace}
      />
    </li>
  );
};

const LeftSpots = ({
  person,
  services,
}: {
  person: PeopleDashboardPerson;
  services: readonly PersonService[];
}) => {
  const now = useMemo(() => currentDate(), []);
  const { rows, isOn, loading, failure } = useLeftSpots(
    person.id,
    services,
    now
  );
  // Kept by key: once someone else has the spot, the roster no longer ties it to this person.
  const [replaced, setReplaced] = useState<
    ReadonlyMap<
      string,
      { readonly row: SpotRow; readonly replacement: Replacement }
    >
  >(new Map());
  // The roster decides, so an undone or refused replacement can be made again.
  const theirs = new Set(rows.map(({ key }) => key));
  const shown = [
    ...rows.map((row): ShownSpot => ({ row, name: undefined })),
    ...[...replaced.values()].flatMap(({ row, replacement }): ShownSpot[] => {
      if (theirs.has(row.key)) {
        return [];
      }
      return isOn(row.key, replacement.id)
        ? [{ row, name: replacement.fullName }]
        : [{ row: { ...row, planPersonId: null }, name: undefined }];
    }),
  ].toSorted(
    (a, b) =>
      a.row.plan.sortDate.getTime() - b.row.plan.sortDate.getTime() ||
      a.row.key.localeCompare(b.row.key)
  );
  return (
    <div className="flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain max-md:px-4 md:max-h-[60dvh]">
      <ul className="divide-border/60 flex flex-col divide-y">
        {shown.map(({ row, name }) => (
          <SpotItem
            key={row.key}
            row={row}
            person={person}
            replacedBy={name}
            now={now}
            onReplace={(replacement) => {
              setReplaced(
                (current) =>
                  new Map([...current, [row.key, { row, replacement }]])
              );
            }}
          />
        ))}
      </ul>
      {loading ? <Skeleton variant="control" className="h-11" /> : null}
      {failure === null ? null : (
        <InlineRetry label="Couldn’t load every plan." failure={failure} />
      )}
      {shown.length === 0 && !loading && failure === null ? (
        <p className="text-muted-foreground text-sm">Nothing left to fill.</p>
      ) : null}
    </div>
  );
};

/** Right after someone's days are blocked: the services they will miss, each with Replace. */
export const FillInDialog = ({
  person,
  services,
  onClose,
}: {
  person: PeopleDashboardPerson;
  /** The services on the blocked days, or `null` while closed. */
  services: readonly PersonService[] | null;
  onClose: () => void;
}) => (
  <ResponsiveDialog
    open={services !== null}
    onOpenChange={(open) => {
      if (!open) {
        onClose();
      }
    }}
  >
    <ResponsiveDialogContent className="sm:max-w-md">
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>
          Who fills in for <ReplayMask>{person.name}</ReplayMask>?
        </ResponsiveDialogTitle>
      </ResponsiveDialogHeader>
      {services === null ? null : (
        <LeftSpots person={person} services={services} />
      )}
      <ResponsiveDialogFooter>
        <Button onClick={onClose}>Done</Button>
      </ResponsiveDialogFooter>
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);
