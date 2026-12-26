import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import {
  countSpots,
  usualSpots,
} from "@pcobooster/planning-center-models/usual-staffing";
import type {
  UsualSpot,
  UsualSpots,
} from "@pcobooster/planning-center-models/usual-staffing";
import { ListPlus } from "lucide-react";
import { useId, useMemo, useState } from "react";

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
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import { useServiceTypePositions } from "@/hooks/use-service-type-positions";
import { useUsualStaffing } from "@/hooks/use-usual-staffing";
import { isUpcoming } from "@/lib/schedule/upcoming";

const listNames = new Intl.ListFormat("en", { type: "conjunction" });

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

const UsualSpotsForm = ({
  spots: { teams, splitTeamNames },
  plan,
  onClose,
}: {
  spots: UsualSpots;
  plan: { serviceTypeId: string; planId: string };
  onClose: () => void;
}) => {
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(() => new Set());
  const open = useOpenSpots(plan, onClose);
  const openOnce = useMutateOnce(open);
  const failedIds = new Set(open.failed.map(({ positionId }) => positionId));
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
  const count = countSpots(chosen);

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
        {splitTeamNames.length === 0 ? null : (
          <ResponsiveDialogDescription>
            Leaves out {listNames.format(splitTeamNames)}, scheduled by service
            time.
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

/** The spots recent plans filled; null until that is known, or when they say too little. */
const useUsualSpots = (
  serviceTypeId: string,
  isWanted: boolean
): UsualSpots | null => {
  const { data: usual } = useUsualStaffing(serviceTypeId, isWanted);
  const hasUsual = usual !== undefined && usual !== null;
  const { data: all } = useServiceTypePositions(
    serviceTypeId,
    isWanted && hasUsual
  );
  return useMemo(
    () => (hasUsual && all !== undefined ? usualSpots(usual, all) : null),
    [all, hasUsual, usual]
  );
};

/** On a plan with no positions, opens the ones recent plans filled, to review first. */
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
}) => {
  const abilities = useServiceTypeAbilities(serviceTypeId);
  const canOpen =
    groups?.length === 0 &&
    dateKey !== null &&
    isUpcoming(dateKey) &&
    // Someone who schedules only the teams they lead can't set up a whole plan.
    abilities?.scheduleAllTeams === true;
  const spots = useUsualSpots(serviceTypeId, canOpen);
  const count = countSpots(spots?.teams.flatMap((team) => team.spots) ?? []);
  const [open, setOpen] = useState(false);
  /** The spots as they were on opening, since the plan has positions once some are saved. */
  const [offered, setOffered] = useState<UsualSpots | null>(null);

  return (
    <>
      {canOpen && count > 0 ? (
        <Button
          type="button"
          className="flex-1 md:flex-none"
          onClick={() => {
            setOffered(spots);
            setOpen(true);
          }}
        >
          <ListPlus aria-hidden />
          {`Open ${count} usual ${count === 1 ? "spot" : "spots"}`}
        </Button>
      ) : null}
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent desktopClassName="sm:max-w-md">
          {open && offered !== null ? (
            <UsualSpotsForm
              spots={offered}
              plan={{ serviceTypeId, planId }}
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
