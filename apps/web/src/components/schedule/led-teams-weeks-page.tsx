import type { ServiceType } from "@pcobooster/planning-center-models/types";

import { BackToServices } from "@/components/back-to-services";
import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { PageScrollArea, PageShell } from "@/components/page-shell";
import { PersonHighlightProvider } from "@/components/schedule/person-highlight";
import {
  LED_TEAMS_SCOPE,
  WeeksScopeSelect,
  WeeksViewTabs,
} from "@/components/schedule/weeks-controls";
import { WeeksGridSkeleton } from "@/components/schedule/weeks-skeletons";
import { WeeksTable } from "@/components/schedule/weeks-table";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import { usePageTitle } from "@/hooks/use-page-title";
import { usePeopleDashboardRoster } from "@/hooks/use-people-dashboard";
import { useServiceTypes } from "@/hooks/use-service-types";
import { useWeeks } from "@/hooks/use-weeks";
import { ledTeamsByServiceType } from "@/lib/schedule/led-teams";
import type { WeeksView } from "@/lib/weeks-view";

const ServiceTypeWeeks = ({
  serviceTypeId,
  teamIds,
  view,
}: {
  serviceTypeId: string;
  teamIds: ReadonlySet<string>;
  view: WeeksView;
}) => {
  const { weeks, plansQuery, error, isRetrying, retryFailed } =
    useWeeks(serviceTypeId);
  const plansFailed = weeks.length === 0 && plansQuery.isError;
  const failure = plansFailed ? plansQuery.error : error;
  return (
    <>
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
          serviceTypeId={serviceTypeId}
          view={view}
          weeks={weeks}
          isPending={plansQuery.isPending}
          teamIds={teamIds}
        />
      )}
    </>
  );
};

/** One service type's weeks, read once they are scrolled to. */
const ServiceTypeSection = ({
  serviceType: { id, name },
  teamIds,
  view,
}: {
  serviceType: ServiceType;
  teamIds: ReadonlySet<string>;
  view: WeeksView;
}) => {
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLElement>();
  return (
    <section ref={ref} aria-label={name} className="flex flex-col gap-2">
      <h2 className="sticky left-0 w-fit px-1 text-base font-semibold">
        {name}
      </h2>
      {beenOnScreen ? (
        <ServiceTypeWeeks serviceTypeId={id} teamIds={teamIds} view={view} />
      ) : (
        <WeeksGridSkeleton />
      )}
    </section>
  );
};

/** The coming weeks of the teams this person leads, one grid for each service type. */
export const LedTeamsWeeksPage = ({ view }: { view: WeeksView }) => {
  usePageTitle("Weeks · Teams I lead");
  const rosterQuery = usePeopleDashboardRoster();
  const serviceTypesQuery = useServiceTypes();
  const failed = [rosterQuery, serviceTypesQuery].find(
    ({ data, isError }) => data === undefined && isError
  );
  const sections =
    rosterQuery.data === undefined || serviceTypesQuery.data === undefined
      ? null
      : ledTeamsByServiceType(rosterQuery.data, serviceTypesQuery.data);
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
        <PersonHighlightProvider>
          <div className="flex flex-col gap-8">
            {sections?.map(({ serviceType, teamIds }) => (
              <ServiceTypeSection
                key={serviceType.id}
                serviceType={serviceType}
                teamIds={teamIds}
                view={view}
              />
            ))}
          </div>
        </PersonHighlightProvider>
      </PageScrollArea>
    </PageShell>
  );
};
