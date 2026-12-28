import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import { openRosterSeats } from "@pcobooster/planning-center-models/open-seats";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { Sparkles } from "@pcobooster/ui/icons";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { BackToServices } from "@/components/back-to-services";
import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { NotFoundMessage } from "@/components/not-found-message";
import { PageScrollArea, PageShell } from "@/components/page-shell";
import { PersonHighlightProvider } from "@/components/schedule/person-highlight";
import { OpenUsualSpots } from "@/components/schedule/usual-spots-dialog";
import type { EmptyPlan } from "@/components/schedule/usual-spots-dialog";
import {
  WeeksScopeSelect,
  WeeksSteps,
  WeeksViewTabs,
} from "@/components/schedule/weeks-controls";
import { WeeksMoreMenu } from "@/components/schedule/weeks-more-menu";
import {
  RepeatChoices,
  ReviewHeader,
  ReviewTeamSelect,
} from "@/components/schedule/weeks-review-actions";
import { WeeksTable } from "@/components/schedule/weeks-table";
import type { FillPosition } from "@/components/schedule/weeks-team";
import { SectionHeader } from "@/components/section-header";
import { Button } from "@/components/ui/button";
import { useFillLineup } from "@/hooks/use-fill-lineup";
import { usePageTitle } from "@/hooks/use-page-title";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
import { useIsCountingOpen } from "@/hooks/use-usual-staffing";
import { useWeeks, useWeeksReview } from "@/hooks/use-weeks";
import type { ReviewWeek, WeekPlan } from "@/hooks/use-weeks";
import {
  readRotation,
  rememberRotation,
  useWeeksRepeat,
  withReviewedSeats,
} from "@/hooks/use-weeks-repeat";
import type { WeeksRepeat } from "@/hooks/use-weeks-repeat";
import type { WeeksView } from "@/lib/weeks-view";

const NOTHING_TO_REVIEW: ReviewWeek[] = [];

/** Whether the church has no such service type. Unsure counts as no: a saved list can be old. */
const useServiceTypeMissing = (serviceTypeId: string): boolean => {
  const { data, error, fetchStatus } = useServiceTypes();
  return (
    data !== undefined &&
    error === null &&
    fetchStatus === "idle" &&
    data.every(({ id }) => id !== serviceTypeId)
  );
};

/** Names the page after its service type, and gives that name back. */
const useWeeksTitle = (serviceTypeId: string): string | undefined => {
  const { data: serviceTypes } = useServiceTypes();
  const name = serviceTypes?.find(({ id }) => id === serviceTypeId)?.name;
  usePageTitle(name === undefined ? null : `Weeks · ${name}`);
  return name;
};

/** Shows the weeks from a day on, or the next ones, and keeps that in the address. */
const useStepWeeks = () => {
  const navigate = useNavigate();
  return (from: string | undefined) => {
    void navigate({
      to: ".",
      search: ({ view }) => ({ view, from }),
      replace: true,
      resetScroll: false,
    });
  };
};

/** No weeks to show, because the service type is gone or its plans didn't load. */
const WeeksUnavailable = ({
  missing,
  plansQuery,
}: {
  missing: boolean;
  plansQuery: ReturnType<typeof useWeeks>["plansQuery"];
}) => (
  <PageShell layout="center">
    {missing ? (
      <NotFoundMessage
        title="Service type not found"
        action={<BackToServices />}
      />
    ) : (
      <>
        <h1 className="sr-only">Weeks</h1>
        <LoadErrorPage
          title="Couldn’t load plans"
          error={plansQuery.error}
          retrying={plansQuery.isFetching}
          onRetry={() => {
            void plansQuery.refetch();
          }}
        />
      </>
    )}
  </PageShell>
);

/** Each week's open seats that have a roster to suggest from, on the teams wanted. */
const openWeeks = (
  weeks: readonly WeekPlan[],
  isWanted: (teamId: string) => boolean
): ReviewWeek[] =>
  weeks.flatMap(({ plan, dateKey, groups }) => {
    const seats = openRosterSeats(plan.id, groups ?? []).filter(({ teamId }) =>
      isWanted(teamId)
    );
    return seats.length === 0 ? [] : [{ planId: plan.id, dateKey, seats }];
  });

/** The weeks nobody has set up yet: no positions, open or filled. */
const emptyWeeks = (
  weeks: readonly WeekPlan[],
  canSchedule: boolean
): EmptyPlan[] =>
  weeks.flatMap(({ plan, dateKey, groups }) =>
    canSchedule && groups?.length === 0 ? [{ planId: plan.id, dateKey }] : []
  );

/** The teams with a seat in the review, by name. */
const teamsIn = (weeks: readonly ReviewWeek[]) => {
  const names = new Map(
    weeks.flatMap(({ seats }) =>
      seats.map(({ teamId, teamName }) => [teamId, teamName] as const)
    )
  );
  return [...names]
    .map(([id, name]) => ({ id, name }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
};

/** The open seats as they were when suggestions were asked for, so cells stay put. */
interface WeeksFill {
  weeks: readonly ReviewWeek[];
  /** The only team to fill; every team when null. */
  teamId: string | null;
  /** The only position to fill; every one of the team's when null. */
  position: FillPosition | null;
}

const seatsToFill = (fill: WeeksFill | null): readonly ReviewWeek[] => {
  if (fill === null) {
    return NOTHING_TO_REVIEW;
  }
  const { weeks, teamId, position } = fill;
  return teamId === null
    ? weeks
    : weeks.flatMap((week) => {
        const seats = week.seats.filter(
          (seat) =>
            seat.teamId === teamId &&
            (position === null || position.ids.has(seat.positionId))
        );
        return seats.length === 0 ? [] : [{ ...week, seats }];
      });
};

/** Whether there are weeks and each shows the plan as it is now, not a saved copy. */
const areCurrent = (weeks: readonly WeekPlan[]): boolean =>
  weeks.length > 0 && weeks.every(({ current }) => current);

const countSeats = (weeks: readonly ReviewWeek[]): number =>
  weeks.reduce((total, { seats }) => total + seats.length, 0);

/** The service type, the view, and what can be done with the weeks. */
const WeeksHeader = ({
  serviceTypeId,
  view,
  weeks,
  openCount,
  canRepeat,
  emptyPlans,
  onFill,
  onRepeat,
}: {
  serviceTypeId: string;
  view: WeeksView;
  weeks: readonly WeekPlan[];
  /** Open seats that can be filled together; none hides the button. */
  openCount: number;
  canRepeat: boolean;
  /** Weeks without positions, to open the usual ones on. */
  emptyPlans: readonly EmptyPlan[];
  onFill: () => void;
  onRepeat: () => void;
}) => (
  <>
    <SectionHeader title="Weeks" views={<WeeksViewTabs view={view} />} />
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 max-md:gap-2">
      <div className="flex min-w-0 items-center max-md:contents">
        <WeeksScopeSelect scope={serviceTypeId} />
      </div>
      <div className="flex flex-wrap items-center gap-2 max-md:contents">
        <div className="empty:hidden max-md:order-2">
          <OpenUsualSpots
            serviceTypeId={serviceTypeId}
            plans={emptyPlans}
            place="weeks"
          />
        </div>
        {openCount === 0 ? null : (
          <Button type="button" variant="secondary" onClick={onFill}>
            <Sparkles aria-hidden className="max-md:hidden" />
            Fill {openCount}
            <span className="max-md:sr-only"> open</span>
          </Button>
        )}
        {view === "unanswered" ? null : (
          <WeeksMoreMenu
            serviceTypeId={serviceTypeId}
            view={view}
            weeks={weeks}
            onRepeat={canRepeat ? onRepeat : undefined}
          />
        )}
      </div>
    </header>
  </>
);

/** While one team is being filled or repeated, the others step aside. */
const onlyTeam = (
  review: Pick<WeeksRepeat, "teamId"> | null
): ReadonlySet<string> | undefined =>
  isNonEmptyString(review?.teamId) ? new Set([review.teamId]) : undefined;

/** What a review is limited to: the team to fill, or the team that takes turns and how often. */
const ReviewChoices = ({
  serviceTypeId,
  filling,
  repeat,
  repeated,
  disabled,
  onFill,
  onRepeat,
}: {
  serviceTypeId: string;
  filling: WeeksFill | null;
  repeat: WeeksRepeat | null;
  repeated: Pick<ReturnType<typeof useWeeksRepeat>, "teams" | "isEmpty">;
  disabled: boolean;
  onFill: (teamId: string | null) => void;
  onRepeat: (choice: Pick<WeeksRepeat, "rotation" | "teamId">) => void;
}) => {
  if (repeat !== null) {
    return (
      <RepeatChoices
        repeat={repeat}
        teams={repeated.teams}
        isEmpty={repeated.isEmpty}
        disabled={disabled}
        onChange={(change) => {
          const { rotation, teamId } = { ...repeat, ...change };
          rememberRotation(serviceTypeId, rotation);
          onRepeat({ rotation, teamId });
        }}
      />
    );
  }
  return filling === null ? null : (
    <ReviewTeamSelect
      label="Team to fill"
      teamId={filling.teamId}
      position={filling.position}
      teams={teamsIn(filling.weeks)}
      disabled={disabled}
      onChange={onFill}
    />
  );
};

/** A service type's coming weeks side by side, filled together so no one carries every week. */
export const WeeksPage = ({
  serviceTypeId,
  view,
  from,
}: {
  serviceTypeId: string;
  view: WeeksView;
  /** The day the weeks start from; the next ones when absent. */
  from: string | undefined;
}) => {
  const {
    weeks,
    earlier,
    later,
    isPending,
    plansQuery,
    error,
    isRetrying,
    retryFailed,
    // Who hasn't answered is about the next weeks, wherever the grid is.
  } = useWeeks(serviceTypeId, {
    from: view === "unanswered" ? undefined : from,
  });
  const stepTo = useStepWeeks();
  const controls = usePlanControls(serviceTypeId);
  const isCounting = useIsCountingOpen(serviceTypeId);
  const serviceTypeMissing = useServiceTypeMissing(serviceTypeId);
  const serviceTypeName = useWeeksTitle(serviceTypeId);
  const [filling, setFilling] = useState<WeeksFill | null>(null);
  const fillWeeks = useMemo(() => seatsToFill(filling), [filling]);
  const [repeat, setRepeat] = useState<WeeksRepeat | null>(null);
  const repeated = useWeeksRepeat(serviceTypeId, repeat);
  const reviewWeeks = repeat === null ? fillWeeks : repeated.reviewWeeks;
  const reviewing = repeat !== null || filling !== null;
  const review = useWeeksReview(
    serviceTypeId,
    reviewWeeks,
    repeat === null ? null : repeated.earlierTeam
  );
  const closeReview = () => {
    setFilling(null);
    setRepeat(null);
    review.reset();
  };
  const { adding, added, failures, fill, reset } = useFillLineup({
    serviceTypeId,
    onFilled: closeReview,
  });
  const remaining = [...review.picks.values()].filter(
    ({ seat }) => !added.has(seat.key)
  );
  const fillable = openWeeks(weeks, controls.canScheduleTeam);
  const canSchedule =
    controls.schedule && view === "positions" && areCurrent(weeks);
  const seatsFor = (planId: string, position: TeamPosition | null) =>
    reviewWeeks
      .find((week) => week.planId === planId)
      ?.seats.filter(
        ({ teamId, positionId }) =>
          teamId === position?.teamId && positionId === position.id
      ) ?? [];
  const canFill = canSchedule && !isCounting;
  const startFill = (
    teamId: string | null,
    position: FillPosition | null = null
  ) => {
    reset();
    review.reset();
    setFilling({ weeks: fillable, teamId, position });
  };
  const startRepeat = (choice: Pick<WeeksRepeat, "rotation" | "teamId">) => {
    reset();
    review.reset();
    setRepeat({ ...choice, weeks });
  };

  if (weeks.length === 0 && (serviceTypeMissing || plansQuery.isError)) {
    return (
      <WeeksUnavailable missing={serviceTypeMissing} plansQuery={plansQuery} />
    );
  }

  return (
    <PageShell layout="fill">
      {reviewing ? (
        <ReviewHeader
          title={repeat === null ? "Suggested lineup" : "Repeat teams"}
          serviceTypeName={serviceTypeName}
          weeks={weeks}
          adding={adding !== null}
          added={added.size}
          picked={review.picks.size}
          remaining={remaining.length}
          onCancel={closeReview}
          onAdd={() => {
            void fill(remaining);
          }}
        >
          <ReviewChoices
            serviceTypeId={serviceTypeId}
            filling={filling}
            repeat={repeat}
            repeated={repeated}
            disabled={adding !== null}
            onFill={startFill}
            onRepeat={startRepeat}
          />
        </ReviewHeader>
      ) : (
        <WeeksHeader
          serviceTypeId={serviceTypeId}
          view={view}
          weeks={weeks}
          openCount={canFill ? countSeats(fillable) : 0}
          canRepeat={canSchedule}
          emptyPlans={emptyWeeks(weeks, canSchedule)}
          onFill={() => {
            startFill(null);
          }}
          onRepeat={() => {
            startRepeat({
              rotation: readRotation(serviceTypeId),
              teamId: null,
            });
          }}
        />
      )}
      {repeated.error === null ? null : (
        <LoadErrorAlert
          title="Couldn’t load earlier teams"
          error={repeated.error}
          retrying={repeated.isRetrying}
          onRetry={() => {
            repeated.retry();
          }}
        />
      )}
      {error === null ? null : (
        <LoadErrorAlert
          title="Couldn’t load some weeks"
          error={error}
          retrying={isRetrying}
          onRetry={retryFailed}
        />
      )}
      {review.query.error === null ? null : (
        <LoadErrorAlert
          title="Couldn’t suggest people"
          error={review.query.error}
          retrying={review.query.isFetching}
          onRetry={() => {
            void review.query.refetch();
          }}
        />
      )}
      <PageScrollArea axis="both">
        <PersonHighlightProvider>
          <WeeksTable
            serviceTypeId={serviceTypeId}
            view={view}
            weeks={
              repeat === null ? weeks : withReviewedSeats(weeks, reviewWeeks)
            }
            isPending={isPending}
            teamIds={onlyTeam(repeat ?? filling)}
            steps={
              <WeeksSteps
                earlier={earlier}
                later={later}
                disabled={reviewing}
                onStep={stepTo}
              />
            }
            fill={{
              reviewing,
              seatsFor,
              review,
              added,
              failures,
              adding,
              onFillPosition: canFill
                ? (position) => {
                    startFill(position.teamId, position);
                  }
                : undefined,
            }}
          />
        </PersonHighlightProvider>
      </PageScrollArea>
    </PageShell>
  );
};
