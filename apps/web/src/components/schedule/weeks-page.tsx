import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { openRosterSeats } from "@pcobooster/planning-center-models/open-seats";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { buildWeeksGrid } from "@pcobooster/planning-center-models/weeks-grid";
import { useNavigate } from "@tanstack/react-router";
import { ListMusic, Sparkles } from "lucide-react";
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
import { PrintWeeksButton } from "@/components/schedule/print-weeks";
import { WeekCell, WeekHeading } from "@/components/schedule/weeks-cells";
import { WeeksPeopleTeam } from "@/components/schedule/weeks-people-team";
import {
  positionColumnClassName,
  positionColumnWidth,
  weekColumnClassName,
  weekColumnWidth,
  WeeksGridSkeleton,
} from "@/components/schedule/weeks-skeletons";
import { WeeksTeam } from "@/components/schedule/weeks-team";
import { SetsLink } from "@/components/songs/sets-link";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFillLineup } from "@/hooks/use-fill-lineup";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePageTitle } from "@/hooks/use-page-title";
import {
  usePlanControls,
  useServiceTypeAbilities,
} from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
import { useIsCountingOpen } from "@/hooks/use-usual-staffing";
import { useWeeks, useWeeksReview } from "@/hooks/use-weeks";
import type { ReviewWeek, WeekPlan } from "@/hooks/use-weeks";
import { parseWeeksView } from "@/lib/weeks-view";
import type { WeeksView } from "@/lib/weeks-view";

const NOTHING_TO_REVIEW: ReviewWeek[] = [];

const WeeksViewTabs = ({ view }: { view: WeeksView }) => {
  const navigate = useNavigate({ from: "/services/$serviceTypeId/" });
  return (
    <Tabs
      value={view}
      onValueChange={(value) => {
        const next = parseWeeksView(String(value));
        void navigate({
          search: next === "positions" ? {} : { view: next },
          replace: true,
          resetScroll: false,
        });
      }}
    >
      <TabsList>
        <TabsTrigger value="positions">Positions</TabsTrigger>
        <TabsTrigger value="people">People</TabsTrigger>
      </TabsList>
    </Tabs>
  );
};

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
          search: true,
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

/** Waits for every week's teams, so it isn't said too early. */
const NoWeekPositions = ({ weeks }: { weeks: readonly WeekPlan[] }) =>
  weeks.every(({ groups }) => groups?.length === 0) ? (
    <tbody>
      <tr>
        <td
          colSpan={weeks.length + 1}
          className="text-muted-foreground border-border/60 border-t px-3.5 py-3 text-sm"
        >
          <span className="sticky left-3.5">No positions yet</span>
        </td>
      </tr>
    </tbody>
  ) : null;

const countSeats = (weeks: readonly ReviewWeek[]): number =>
  weeks.reduce((total, { seats }) => total + seats.length, 0);

/** The service type and view, or what the open review can do. */
const WeeksHeader = ({
  serviceTypeId,
  view,
  weeks,
  openCount,
  review,
  onFill,
  onCancel,
  onAdd,
}: {
  serviceTypeId: string;
  view: WeeksView;
  weeks: readonly WeekPlan[];
  /** Open seats that can be filled together; none hides the button. */
  openCount: number;
  review: {
    readonly adding: boolean;
    readonly added: number;
    readonly picked: number;
    readonly remaining: number;
  } | null;
  onFill: () => void;
  onCancel: () => void;
  onAdd: () => void;
}) => (
  <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
    <h1 className="sr-only">Weeks</h1>
    <div className="flex min-w-0 items-center gap-2 max-md:w-full">
      <ServiceTypeSelect serviceTypeId={serviceTypeId} />
      {review === null ? (
        <SetsLink serviceTypeId={serviceTypeId}>
          <ListMusic aria-hidden />
          Sets
        </SetsLink>
      ) : null}
    </div>
    {review === null ? (
      <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:justify-between">
        {openCount === 0 ? null : (
          <Button type="button" variant="secondary" onClick={onFill}>
            <Sparkles aria-hidden />
            Fill {openCount} open
          </Button>
        )}
        <PrintWeeksButton
          serviceTypeId={serviceTypeId}
          view={view}
          weeks={weeks}
        />
        <WeeksViewTabs view={view} />
      </div>
    ) : (
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          disabled={review.adding}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="button"
          disabled={review.adding || review.remaining === 0}
          onClick={onAdd}
        >
          {review.adding ? <Spinner /> : null}
          {review.adding
            ? `Adding ${review.added + 1} of ${review.picked}`
            : `Add ${review.remaining || ""}`.trim()}
        </Button>
      </div>
    )}
  </header>
);

/** The weeks' dates in one line, for the top of a phone. */
const WeekDates = ({ weeks }: { weeks: readonly WeekPlan[] }) => {
  const orgTimeZone = useOrganizationTimeZone();
  return (
    <div className="flex py-2 text-sm font-semibold">
      <span className={`${positionColumnWidth} bg-card sticky left-0`} />
      {weeks.map(({ plan, dateKey }) => (
        <span key={plan.id} className={`${weekColumnWidth} px-3`}>
          {formatCalendarDateLabel(
            new Date(dateKey),
            orgTimeZone,
            "weekdayMonthDay"
          )}
        </span>
      ))}
    </div>
  );
};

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
  const { canScheduleTeam } = usePlanControls(serviceTypeId);
  const isCounting = useIsCountingOpen(serviceTypeId);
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
  const remaining = [...review.picks.values()].filter(
    ({ seat }) => !added.has(seat.key)
  );
  const fillable = openWeeks(weeks);
  const canFill =
    view === "positions" &&
    fillable.length > 0 &&
    weeks.every(({ current }) => current) &&
    !isCounting &&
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
      <WeeksHeader
        serviceTypeId={serviceTypeId}
        view={view}
        weeks={weeks}
        openCount={canFill ? countSeats(fillable) : 0}
        review={
          reviewWeeks.length > 0
            ? {
                adding: adding !== null,
                added: added.size,
                picked: review.picks.size,
                remaining: remaining.length,
              }
            : null
        }
        onFill={() => {
          reset();
          setReviewWeeks(fillable);
        }}
        onCancel={closeReview}
        onAdd={() => {
          void fill(remaining);
        }}
      />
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
        <PhoneSideScroll headings={<WeekDates weeks={weeks} />}>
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
                        className={`${positionColumnClassName} bg-card top-0 z-20`}
                      >
                        <span className="sr-only">
                          {view === "people" ? "Person" : "Position"}
                        </span>
                      </th>
                      {weeks.map((week) => (
                        <th
                          key={week.plan.id}
                          scope="col"
                          className={`${weekColumnClassName} bg-card top-0 z-[15] snap-start scroll-ml-28 py-2 text-left md:sticky`}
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
                    (team) =>
                      view === "people" ? (
                        <WeeksPeopleTeam
                          key={team.teamId}
                          serviceTypeId={serviceTypeId}
                          teamId={team.teamId}
                          teamName={team.teamName}
                          weeks={weeks}
                        />
                      ) : (
                        <WeeksTeam
                          key={team.teamId}
                          serviceTypeId={serviceTypeId}
                          team={team}
                          weeks={weeks}
                          renderCell={({
                            week,
                            position,
                            conflicts,
                            usuallyOpen,
                          }) => (
                            <WeekCell
                              serviceTypeId={serviceTypeId}
                              week={week}
                              position={position}
                              canSchedule={canScheduleTeam(team.teamId)}
                              conflicts={conflicts}
                              seats={
                                usuallyOpen
                                  ? []
                                  : seatsFor(week.plan.id, position)
                              }
                              review={review}
                              added={added}
                              failures={failures}
                              adding={adding}
                            />
                          )}
                        />
                      )
                  )}
                  <NoWeekPositions weeks={weeks} />
                </table>
              </div>
            </PersonHighlightProvider>
          )}
        </PhoneSideScroll>
      </PageScrollArea>
    </PageShell>
  );
};
