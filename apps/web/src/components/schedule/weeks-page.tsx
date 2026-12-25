import { openRosterSeats } from "@pcobooster/planning-center-models/open-seats";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { useNavigate } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { useState } from "react";

import { BackToServices } from "@/components/back-to-services";
import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { NotFoundMessage } from "@/components/not-found-message";
import {
  PageScrollArea,
  PageShell,
  PhoneSideScroll,
} from "@/components/page-shell";
import { PersonHighlightProvider } from "@/components/schedule/person-highlight";
import { WeekCell, WeekHeading } from "@/components/schedule/weeks-cells";
import {
  positionColumnWidth,
  weekColumnWidth,
  WeeksGridSkeleton,
} from "@/components/schedule/weeks-skeletons";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { useFillLineup } from "@/hooks/use-fill-lineup";
import { usePageTitle } from "@/hooks/use-page-title";
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
import { useWeeks, useWeeksReview } from "@/hooks/use-weeks";
import type { ReviewWeek, WeekPlan } from "@/hooks/use-weeks";
import { buildWeeksGrid } from "@/lib/schedule/weeks-grid";

const NOTHING_TO_REVIEW: ReviewWeek[] = [];

const stickyColumnClassName = `${positionColumnWidth} sticky left-0 z-10 px-3.5 text-left align-top`;
const weekColumnClassName = `${weekColumnWidth} px-1 align-top`;

const ServiceTypeSelect = ({ serviceTypeId }: { serviceTypeId: string }) => {
  const navigate = useNavigate();
  const { data: serviceTypes } = useServiceTypes();
  return (
    <NativeSelect
      aria-label="Service type"
      className="min-w-0 max-md:flex-1"
      value={serviceTypeId}
      onChange={(event) => {
        void navigate({
          to: "/services/$serviceTypeId",
          params: { serviceTypeId: event.target.value },
          replace: true,
        });
      }}
    >
      {serviceTypes?.map(({ id, name }) => (
        <NativeSelectOption key={id} value={id}>
          {name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
};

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

/** A service type's coming weeks side by side, filled together so no one carries every week. */
export const WeeksPage = ({ serviceTypeId }: { serviceTypeId: string }) => {
  const { weeks, plansQuery, error, isRetrying, retryFailed } =
    useWeeks(serviceTypeId);
  const abilities = useServiceTypeAbilities(serviceTypeId);
  const serviceTypeMissing = useServiceTypeMissing(serviceTypeId);
  useWeeksTitle(serviceTypeId);
  /** The open seats as they were when suggestions were asked for, so cells stay put. */
  const [reviewWeeks, setReviewWeeks] = useState(NOTHING_TO_REVIEW);
  const review = useWeeksReview(serviceTypeId, reviewWeeks);
  const closeReview = () => {
    setReviewWeeks(NOTHING_TO_REVIEW);
    review.reset();
  };
  const { adding, added, failures, fill, reset } = useFillLineup({
    serviceTypeId,
    onFilled: closeReview,
  });
  const isReviewing = reviewWeeks.length > 0;
  const remaining = [...review.picks.values()].filter(
    ({ seat }) => !added.has(seat.key)
  );
  const fillable = openWeeks(weeks);
  const canFill =
    fillable.length > 0 &&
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

  if (weeks.length === 0 && (serviceTypeMissing || plansQuery.isError)) {
    return (
      <WeeksUnavailable missing={serviceTypeMissing} plansQuery={plansQuery} />
    );
  }

  return (
    <PageShell layout="fill">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <h1 className="sr-only">Weeks</h1>
        <ServiceTypeSelect serviceTypeId={serviceTypeId} />
        {isReviewing ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={adding !== null}
              onClick={closeReview}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={adding !== null || remaining.length === 0}
              onClick={() => {
                void fill(remaining);
              }}
            >
              {adding === null ? null : <Spinner />}
              {adding === null
                ? `Add ${remaining.length || ""}`.trim()
                : `Adding ${added.size + 1} of ${review.picks.size}`}
            </Button>
          </div>
        ) : null}
        {!isReviewing && canFill ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              reset();
              setReviewWeeks(fillable);
            }}
          >
            <Sparkles aria-hidden />
            Fill {countSeats(fillable)} open
          </Button>
        ) : null}
      </header>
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
        <PhoneSideScroll>
          {plansQuery.isPending ? <WeeksGridSkeleton /> : null}
          {!plansQuery.isPending && weeks.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>No upcoming plans</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : null}
          {weeks.length === 0 ? null : (
            <PersonHighlightProvider>
              {/* `clip` rounds the corners without a scroll box, so the headings still stick. */}
              <div className="bg-card border-border/60 w-fit overflow-clip rounded-xl border">
                <table className="border-separate border-spacing-0">
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className={`${stickyColumnClassName} bg-card top-0 z-20`}
                      >
                        <span className="sr-only">Position</span>
                      </th>
                      {weeks.map((week) => (
                        <th
                          key={week.plan.id}
                          scope="col"
                          className={`${weekColumnClassName} bg-card top-0 z-[15] py-2 text-left md:sticky`}
                        >
                          <WeekHeading
                            serviceTypeId={serviceTypeId}
                            week={week}
                          />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  {buildWeeksGrid(weeks.map(({ groups }) => groups)).map(
                    (team) => (
                      <tbody key={team.teamId}>
                        <tr>
                          <th
                            scope="rowgroup"
                            colSpan={weeks.length + 1}
                            className="bg-muted/40 border-border/60 border-t py-2 text-left text-sm font-semibold"
                          >
                            <span className="sticky left-0 inline-block px-3.5">
                              {team.teamName}
                            </span>
                          </th>
                        </tr>
                        {team.rows.map((row) => (
                          <tr key={row.key}>
                            <th
                              scope="row"
                              className={`${stickyColumnClassName} bg-card border-border/60 border-t py-3.5 text-sm font-medium`}
                            >
                              {row.positionName}
                            </th>
                            {weeks.map((week, index) => (
                              <td
                                key={week.plan.id}
                                className={`${weekColumnClassName} border-border/60 border-t py-1`}
                              >
                                <WeekCell
                                  serviceTypeId={serviceTypeId}
                                  week={week}
                                  position={row.cells[index] ?? null}
                                  seats={seatsFor(
                                    week.plan.id,
                                    row.cells[index] ?? null
                                  )}
                                  review={review}
                                  added={added}
                                  failures={failures}
                                  adding={adding}
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    )
                  )}
                </table>
              </div>
            </PersonHighlightProvider>
          )}
        </PhoneSideScroll>
      </PageScrollArea>
    </PageShell>
  );
};
