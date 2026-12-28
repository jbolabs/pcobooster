import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { countSpots } from "@pcobooster/planning-center-models/usual-staffing";
import type {
  UsualSpot,
  UsualSpots,
} from "@pcobooster/planning-center-models/usual-staffing";
import { ListPlus } from "@pcobooster/ui/icons";
import { useId, useState } from "react";

import { PositionPickerIcon } from "@/components/schedule/position-picker-icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Spinner } from "@/components/ui/spinner";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import { useOpenSpots } from "@/hooks/use-open-spots";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useUsualSpots } from "@/hooks/use-usual-spots";
import { listNames } from "@/lib/list-names";
import { isUpcoming } from "@/lib/schedule/upcoming";
import { weekDateLabels } from "@/lib/schedule/week-date-labels";

const SpotRow = ({
  spot,
  teamName,
  ticked,
  failed,
  locked,
  onTick,
}: {
  spot: UsualSpot;
  teamName: string;
  ticked: boolean;
  failed: boolean;
  locked: boolean;
  onTick: (ticked: boolean) => void;
}) => {
  const id = useId();
  return (
    <li className="flex min-h-9 items-center gap-3 text-sm pointer-coarse:min-h-11">
      <Checkbox
        id={id}
        checked={ticked}
        disabled={locked}
        onCheckedChange={onTick}
      />
      <label
        htmlFor={id}
        className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch"
      >
        <PositionPickerIcon
          teamName={teamName}
          positionName={spot.positionName}
        />
        <span className="min-w-0 flex-1 truncate">{spot.positionName}</span>
        {failed ? (
          <span className="text-destructive shrink-0">Not opened</span>
        ) : null}
        <span className="text-muted-foreground shrink-0 tabular-nums">
          {spot.quantity}
        </span>
      </label>
    </li>
  );
};

/** A plan with no positions yet. */
export interface EmptyPlan {
  readonly planId: string;
  /** The plan's sort instant as an ISO string. */
  readonly dateKey: string;
}

const UsualSpotsForm = ({
  spots: { teams, splitTeamNames },
  serviceTypeId,
  plans,
  onClose,
}: {
  spots: UsualSpots;
  serviceTypeId: string;
  plans: readonly EmptyPlan[];
  onClose: () => void;
}) => {
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(() => new Set());
  const open = useOpenSpots(
    { serviceTypeId, planIds: plans.map(({ planId }) => planId) },
    onClose
  );
  const orgTimeZone = useOrganizationTimeZone();
  const openOnce = useMutateOnce(open);
  const failedByPlan = new Map(
    open.unfinished.map(({ planId, failed }) => [
      planId,
      new Set(failed.map(({ positionId }) => positionId)),
    ])
  );
  const failedIds = new Set(
    [...failedByPlan.values()].flatMap((positionIds) => [...positionIds])
  );
  // After a failure only what is left is offered: the rest is on the plan.
  const shown = teams.flatMap((team) => {
    const spots = team.spots.filter(
      ({ positionId }) => failedIds.size === 0 || failedIds.has(positionId)
    );
    return spots.length === 0 ? [] : [{ ...team, spots }];
  });
  const chosen = shown.flatMap(({ spots }) =>
    spots.filter(({ positionId }) => !leftOut.has(positionId))
  );
  const plansLeft =
    failedByPlan.size === 0
      ? plans
      : plans.filter(({ planId }) => failedByPlan.has(planId));
  const count = countSpots(
    plansLeft.flatMap(({ planId }) =>
      chosen.filter(
        ({ positionId }) => failedByPlan.get(planId)?.has(positionId) !== false
      )
    )
  );

  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (chosen.length > 0) {
          openOnce(chosen);
        }
      }}
    >
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>Usual spots</ResponsiveDialogTitle>
        {plans.length === 1 ? null : (
          <ResponsiveDialogDescription>
            {listNames(
              weekDateLabels(
                plansLeft.map(({ dateKey }) => dateKey),
                orgTimeZone,
                "monthDay"
              )
            )}
          </ResponsiveDialogDescription>
        )}
        {splitTeamNames.length === 0 ? null : (
          <ResponsiveDialogDescription>
            Leaves out {listNames(splitTeamNames)}, scheduled by service time.
          </ResponsiveDialogDescription>
        )}
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain max-md:px-4 md:max-h-[60dvh]">
        {shown.map(({ teamId, teamName, spots }) => (
          <section key={teamId} aria-label={teamName}>
            <h3 className="pb-1 text-sm font-semibold">{teamName}</h3>
            <ul>
              {spots.map((spot) => (
                <SpotRow
                  key={spot.positionId}
                  spot={spot}
                  teamName={teamName}
                  ticked={!leftOut.has(spot.positionId)}
                  failed={failedIds.has(spot.positionId)}
                  locked={open.isPending}
                  onTick={(ticked) => {
                    setLeftOut((current) => {
                      const next = new Set(current);
                      if (ticked) {
                        next.delete(spot.positionId);
                      } else {
                        next.add(spot.positionId);
                      }
                      return next;
                    });
                  }}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <ResponsiveDialogFooter>
        <Button type="submit" disabled={open.isPending || count === 0}>
          {open.isPending ? <Spinner /> : null}
          {open.isPending
            ? "Opening"
            : `Open ${count} ${count === 1 ? "spot" : "spots"}`}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
};

/** Opens the spots recent plans filled on plans with no positions, to review first. */
export const OpenUsualSpots = ({
  serviceTypeId,
  plans,
  place,
}: {
  serviceTypeId: string;
  /** The plans to open them on; none hides the button. */
  plans: readonly EmptyPlan[];
  /** The next step on a plan, or one of several actions in Weeks. */
  place: "plan" | "weeks";
}) => {
  const spots = useUsualSpots(serviceTypeId, plans.length > 0);
  const count = countSpots(spots?.teams.flatMap((team) => team.spots) ?? []);
  const [open, setOpen] = useState(false);
  /** The offer as it was on opening, since plans have positions once some are saved. */
  const [offer, setOffer] = useState<{
    spots: UsualSpots;
    plans: readonly EmptyPlan[];
  } | null>(null);

  return (
    <>
      {count > 0 && spots !== null ? (
        <Button
          type="button"
          variant={place === "plan" ? "default" : "secondary"}
          className={place === "plan" ? "flex-1 md:flex-none" : undefined}
          onClick={() => {
            setOffer({ spots, plans });
            setOpen(true);
          }}
        >
          <ListPlus aria-hidden />
          {place === "plan" ? (
            `Open ${count} usual ${count === 1 ? "spot" : "spots"}`
          ) : (
            <span>
              <span className="max-md:sr-only">Open </span>
              <span className="inline-block max-md:first-letter:uppercase">
                usual spots
              </span>
            </span>
          )}
        </Button>
      ) : null}
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent desktopClassName="sm:max-w-md">
          {open && offer !== null ? (
            <UsualSpotsForm
              spots={offer.spots}
              serviceTypeId={serviceTypeId}
              plans={offer.plans}
              onClose={() => {
                setOpen(false);
              }}
            />
          ) : null}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
};

const NO_PLANS: readonly EmptyPlan[] = [];

/** On a plan with no positions, opens the ones recent plans filled. */
export const UsualSpotsButton = ({
  groups,
  serviceTypeId,
  planId,
  dateKey,
}: {
  groups: readonly TeamPositionGroup[] | undefined;
  serviceTypeId: string;
  planId: string;
  dateKey: string | null;
}) => (
  <OpenUsualSpots
    serviceTypeId={serviceTypeId}
    plans={
      groups?.length === 0 && dateKey !== null && isUpcoming(dateKey)
        ? [{ planId, dateKey }]
        : NO_PLANS
    }
    place="plan"
  />
);
