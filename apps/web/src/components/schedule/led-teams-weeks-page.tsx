import type { ReactNode, Ref } from "react";

import { BackToServices } from "@/components/back-to-services";
import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { PageScrollArea, PageShell } from "@/components/page-shell";
import { PersonHighlightProvider } from "@/components/schedule/person-highlight";
import {
  LED_TEAMS_SCOPE,
  WeeksScopeSelect,
  WeeksSteps,
  WeeksViewTabs,
} from "@/components/schedule/weeks-controls";
import { WeeksMoreMenu } from "@/components/schedule/weeks-more-menu";
import { WeeksGridSkeleton } from "@/components/schedule/weeks-skeletons";
import { WeeksTable } from "@/components/schedule/weeks-table";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import { useKeptState } from "@/hooks/use-kept-state";
import { usePageTitle } from "@/hooks/use-page-title";
import { usePeopleDashboardRoster } from "@/hooks/use-people-dashboard";
import { useServiceTypes } from "@/hooks/use-service-types";
import { useWeeks } from "@/hooks/use-weeks";
import {
  hasNothingPlanned,
  ledTeamsByServiceType,
} from "@/lib/schedule/led-teams";
import type { LedTeamsInServiceType } from "@/lib/schedule/led-teams";
import type { WeeksView } from "@/lib/weeks-view";

const SectionFrame = ({
  name,
  ref,
  more,
  children,
}: {
  name: string;
  ref?: Ref<HTMLElement>;
  /** What else can be done with these weeks. */
  more?: ReactNode;
  children: ReactNode;
}) => (
  <section ref={ref} aria-label={name} className="flex flex-col gap-2">
    <div className="label-inset-card sticky left-0 flex w-fit items-center gap-1 pr-1">
      <h2 className="type-title">{name}</h2>
      {more}
    </div>
    {children}
  </section>
);

interface SectionProps extends LedTeamsInServiceType {
  view: WeeksView;
  /** The day its weeks start from, or undefined for the next ones. */
  from: string | undefined;
  onStep: (from: string | undefined) => void;
}

/** Nothing at all once these teams turn out to have nothing coming up. */
const ServiceTypeWeeks = ({
  serviceType: { id, name },
  teamIds,
  view,
  from,
  onStep,
}: SectionProps) => {
  const {
    weeks,
    earlier,
    later,
    isPending,
    plansQuery,
    error,
    isRetrying,
    retryFailed,
  } = useWeeks(id, {
    // Who hasn't answered is about the next weeks, wherever the grid is.
    from: view === "unanswered" ? undefined : from,
  });
  const plansFailed = weeks.length === 0 && plansQuery.isError;
  const failure = plansFailed ? plansQuery.error : error;
  // Saved plans read as last updated at time zero.
  const plansKnown = plansQuery.dataUpdatedAt > 0 && !isPending && !plansFailed;
  // Once someone has stepped ahead, the way back has to stay.
  if (
    from === undefined &&
    plansKnown &&
    error === null &&
    hasNothingPlanned(weeks, teamIds)
  ) {
    return null;
  }
  return (
    <SectionFrame
      name={name}
      more={
        view === "unanswered" ? undefined : (
          <WeeksMoreMenu
            serviceTypeId={id}
            view={view}
            weeks={weeks}
            teamIds={teamIds}
          />
        )
      }
    >
      {failure === null ? null : (
        <LoadErrorAlert
          title={
            plansFailed ? "Couldn’t load plans" : "Couldn’t load some weeks"
          }
          error={failure}
          retrying={plansFailed ? plansQuery.isFetching : isRetrying}
          onRetry={() => {
            if (plansFailed) {
              void plansQuery.refetch();
            } else {
              retryFailed();
            }
          }}
        />
      )}
      {plansFailed ? null : (
        <WeeksTable
          serviceTypeId={id}
          view={view}
          weeks={weeks}
          isPending={isPending}
          steps={<WeeksSteps earlier={earlier} later={later} onStep={onStep} />}
          teamIds={teamIds}
        />
      )}
    </SectionFrame>
  );
};

/** One service type's weeks, read once they are scrolled to. */
const ServiceTypeSection = (props: SectionProps) => {
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLElement>();
  return beenOnScreen ? (
    <ServiceTypeWeeks {...props} />
  ) : (
    <SectionFrame ref={ref} name={props.serviceType.name}>
      <WeeksGridSkeleton />
    </SectionFrame>
  );
};

/** The coming weeks of the teams this person leads, one grid for each service type. */
export const LedTeamsWeeksPage = ({ view }: { view: WeeksView }) => {
  usePageTitle("Weeks · Teams I lead");
  const [startDays, setStartDays] = useKeptState("weeks.ledFrom", () => ({}));
  const rosterQuery = usePeopleDashboardRoster();
  const serviceTypesQuery = useServiceTypes();
  const failed = [rosterQuery, serviceTypesQuery].find(
    ({ data, isError }) => data === undefined && isError
  );
  const sections =
    rosterQuery.data === undefined || serviceTypesQuery.data === undefined
      ? null
      : ledTeamsByServiceType(
          rosterQuery.data.ledTeams,
          serviceTypesQuery.data
        );
  if (failed !== undefined) {
    return (
      <PageShell layout="center">
        <h1 className="sr-only">Weeks</h1>
        <LoadErrorPage
          title="Couldn’t load your teams"
          error={failed.error}
          retrying={failed.isFetching}
          onRetry={() => {
            void failed.refetch();
          }}
        />
      </PageShell>
    );
  }
  return (
    <PageShell layout="fill">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <h1 className="sr-only">Weeks</h1>
        <div className="flex min-w-0 items-center max-md:w-full">
          <WeeksScopeSelect scope={LED_TEAMS_SCOPE} />
        </div>
        <WeeksViewTabs view={view} />
      </header>
      <PageScrollArea axis="both">
        {sections === null ? <WeeksGridSkeleton /> : null}
        {sections?.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>You don’t lead any teams</EmptyTitle>
            </EmptyHeader>
            <BackToServices />
          </Empty>
        ) : null}
        {sections === null || sections.length === 0 ? null : (
          <PersonHighlightProvider>
            <div className="peer flex flex-col gap-8">
              {sections.map((section) => (
                <ServiceTypeSection
                  key={section.serviceType.id}
                  {...section}
                  view={view}
                  from={startDays[section.serviceType.id]}
                  onStep={(from) => {
                    setStartDays((days) => ({
                      ...days,
                      [section.serviceType.id]: from,
                    }));
                  }}
                />
              ))}
            </div>
            {/* Shown once every section turned out to have nothing coming up. */}
            <Empty className="hidden peer-empty:flex">
              <EmptyHeader>
                <EmptyTitle>Nothing coming up for your teams</EmptyTitle>
              </EmptyHeader>
            </Empty>
          </PersonHighlightProvider>
        )}
      </PageScrollArea>
    </PageShell>
  );
};
