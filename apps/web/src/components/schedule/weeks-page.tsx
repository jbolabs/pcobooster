import { openRosterSeats } from "@pcobooster/planning-center-models/open-seats";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { ListMusic, Repeat, Sparkles } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { BackToServices } from "@/components/back-to-services";
import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { NotFoundMessage } from "@/components/not-found-message";
import { PageScrollArea, PageShell } from "@/components/page-shell";
import { PersonHighlightProvider } from "@/components/schedule/person-highlight";
import { PrintWeeksButton } from "@/components/schedule/print-weeks";
import {
  WeeksScopeSelect,
  WeeksViewTabs,
} from "@/components/schedule/weeks-controls";
import {
  RepeatChoices,
  ReviewActions,
} from "@/components/schedule/weeks-review-actions";
import { WeeksTable } from "@/components/schedule/weeks-table";
import { SetsLink } from "@/components/songs/sets-link";
import { Button } from "@/components/ui/button";
import { useFillLineup } from "@/hooks/use-fill-lineup";
import { usePageTitle } from "@/hooks/use-page-title";
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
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

const useWeeksTitle = (serviceTypeId: string): void => {
  const { data: serviceTypes } = useServiceTypes();
  const name = serviceTypes?.find(({ id }) => id === serviceTypeId)?.name;
  usePageTitle(name === undefined ? null : `Weeks · ${name}`);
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

/** Every week's open seats that have a roster to suggest from. */
const openWeeks = (weeks: readonly WeekPlan[]): ReviewWeek[] =>
  weeks.flatMap(({ plan, dateKey, groups }) => {
    const seats = openRosterSeats(plan.id, groups ?? []);
    return seats.length === 0 ? [] : [{ planId: plan.id, dateKey, seats }];
  });

const countSeats = (weeks: readonly ReviewWeek[]): number =>
  weeks.reduce((total, { seats }) => total + seats.length, 0);

/** The service type and view, or the open review. */
const WeeksHeader = ({
  serviceTypeId,
  view,
  weeks,
  openCount,
  canRepeat,
  review,
  onFill,
  onRepeat,
}: {
  serviceTypeId: string;
  view: WeeksView;
  weeks: readonly WeekPlan[];
  /** Open seats that can be filled together; none hides the button. */
  openCount: number;
  canRepeat: boolean;
  review: ReactNode;
  onFill: () => void;
  onRepeat: () => void;
}) => (
  <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
    <h1 className="sr-only">Weeks</h1>
    <div className="flex min-w-0 items-center gap-2 max-md:w-full">
      <WeeksScopeSelect scope={serviceTypeId} />
      {review === null ? (
        <SetsLink serviceTypeId={serviceTypeId}>
          <ListMusic aria-hidden />
          Sets
        </SetsLink>
      ) : null}
    </div>
    {review ?? (
      <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:justify-between">
        {canRepeat ? (
          <Button type="button" variant="secondary" onClick={onRepeat}>
            <Repeat aria-hidden />
            <span className="max-md:sr-only">Repeat</span>
          </Button>
        ) : null}
        {openCount === 0 ? null : (
          <Button type="button" variant="secondary" onClick={onFill}>
            <Sparkles aria-hidden />
            Fill {openCount}
            <span className="max-md:sr-only"> open</span>
          </Button>
        )}
        {view === "unanswered" ? null : (
          <PrintWeeksButton
            serviceTypeId={serviceTypeId}
            view={view}
            weeks={weeks}
          />
        )}
        <WeeksViewTabs view={view} />
      </div>
    )}
  </header>
);

/** A service type's coming weeks side by side, filled together so no one carries every week. */
export const WeeksPage = ({
  serviceTypeId,
  view,
}: {
  serviceTypeId: string;
  view: WeeksView;
}) => {
  const { weeks, plansQuery, error, isRetrying, retryFailed } =
    useWeeks(serviceTypeId);
  const abilities = useServiceTypeAbilities(serviceTypeId);
  const isCounting = useIsCountingOpen(serviceTypeId);
  const serviceTypeMissing = useServiceTypeMissing(serviceTypeId);
  useWeeksTitle(serviceTypeId);
  /** The open seats as they were when suggestions were asked for, so cells stay put. */
  const [fillWeeks, setFillWeeks] = useState(NOTHING_TO_REVIEW);
  const [repeat, setRepeat] = useState<WeeksRepeat | null>(null);
  const repeated = useWeeksRepeat(serviceTypeId, repeat);
  const reviewWeeks = repeat === null ? fillWeeks : repeated.reviewWeeks;
  const reviewing = repeat !== null || fillWeeks.length > 0;
  const review = useWeeksReview(
    serviceTypeId,
    reviewWeeks,
    repeat === null ? null : repeated.earlierTeam
  );
  const closeReview = () => {
    setFillWeeks(NOTHING_TO_REVIEW);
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
  const fillable = openWeeks(weeks);
  const canSchedule =
    view === "positions" &&
    weeks.length > 0 &&
    weeks.every(({ current }) => current) &&
    // Someone who schedules only the teams they lead can't fill a whole plan.
    abilities?.scheduleAllTeams !== false;
  const seatsFor = (planId: string, position: TeamPosition | null) =>
    reviewWeeks
      .find((week) => week.planId === planId)
      ?.seats.filter(
        ({ teamId, positionId }) =>
          teamId === position?.teamId && positionId === position.id
      ) ?? [];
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
      <WeeksHeader
        serviceTypeId={serviceTypeId}
        view={view}
        weeks={weeks}
        openCount={canSchedule && !isCounting ? countSeats(fillable) : 0}
        canRepeat={canSchedule}
        review={
          reviewing ? (
            <ReviewActions
              adding={adding !== null}
              added={added.size}
              picked={review.picks.size}
              remaining={remaining.length}
              onCancel={closeReview}
              onAdd={() => {
                void fill(remaining);
              }}
            >
              {repeat === null ? null : (
                <RepeatChoices
                  repeat={repeat}
                  teams={repeated.teams}
                  isEmpty={repeated.isEmpty}
                  disabled={adding !== null}
                  onChange={(change) => {
                    const { rotation, teamId } = { ...repeat, ...change };
                    rememberRotation(serviceTypeId, rotation);
                    startRepeat({ rotation, teamId });
                  }}
                />
              )}
            </ReviewActions>
          ) : null
        }
        onFill={() => {
          reset();
          setFillWeeks(fillable);
        }}
        onRepeat={() => {
          startRepeat({
            rotation: readRotation(serviceTypeId),
            teamId: null,
          });
        }}
      />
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
            isPending={plansQuery.isPending}
            fill={{
              reviewing,
              seatsFor,
              review,
              added,
              failures,
              adding,
            }}
          />
        </PersonHighlightProvider>
      </PageScrollArea>
    </PageShell>
  );
};
