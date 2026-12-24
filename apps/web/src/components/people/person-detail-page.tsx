import { NotFound } from "@pcobooster/contracts/faults/not-found";
import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { planningCenterPersonUrl } from "@pcobooster/planning-center-models/planning-center-person-url";
import { ExternalLink } from "lucide-react";
import { useEffect, useMemo } from "react";

import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { PageShell } from "@/components/page-shell";
import { PersonDetailBody } from "@/components/people/detail-body";
import {
  PersonDetailBodySkeleton,
  PersonHeaderSkeleton,
} from "@/components/people/person-skeletons";
import { SchedulePersonButton } from "@/components/people/schedule-person-button";
import { PersonAvatar } from "@/components/people/shared-components";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { HoverLabel } from "@/components/ui/hover-card";
import { LoadingBar } from "@/components/ui/loading-bar";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import {
  usePeopleDashboardPerson,
  usePersonDashboardContext,
} from "@/hooks/use-people-dashboard-person";
import { usePersonBlockouts } from "@/hooks/use-person-blockouts";
import { currentDate } from "@/lib/clock";
import { rememberRecentPerson } from "@/lib/recent-people";
import { ReplayMask } from "@/lib/replay-mask";
import { personSignals } from "@/lib/team-health";

const PlanningCenterPersonLink = ({
  personId,
  name,
}: {
  personId: string;
  name: string;
}) => (
  <HoverLabel
    label="Open in Planning Center"
    side="bottom"
    align="end"
    sideOffset={8}
    trigger={
      <a
        href={planningCenterPersonUrl(personId)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${name} in Planning Center`}
        className={buttonVariants({
          variant: "outline",
          size: "icon-sm",
          className: "shrink-0 max-md:size-9 max-md:rounded-full",
        })}
      />
    }
  >
    <ExternalLink className="size-4" aria-hidden />
  </HoverLabel>
);

const PersonHeading = ({
  person,
  teams,
}: {
  person: PeopleDashboardPerson;
  teams: readonly string[];
}) => {
  const subtitle = [teams.join(", "), person.roles.join(", ")]
    .filter((part) => part !== "")
    .join(" · ");
  return (
    <div className="flex min-w-0 items-center gap-3">
      <PersonAvatar person={person} size="lg" />
      <div className="min-w-0">
        <h1 className="truncate text-xl font-semibold tracking-tight md:text-2xl">
          <ReplayMask>{person.name}</ReplayMask>
        </h1>
        {subtitle === "" ? null : (
          <p className="text-muted-foreground truncate text-sm">{subtitle}</p>
        )}
      </div>
    </div>
  );
};

const OpenInPlanningCenter = ({ personId }: { personId: string }) => (
  <a
    href={planningCenterPersonUrl(personId)}
    target="_blank"
    rel="noopener noreferrer"
    className={buttonVariants({ variant: "outline" })}
  >
    Open in Planning Center
  </a>
);

/** A person Planning Center Services has no record of: they are in People only. */
const NotInServices = ({ personId }: { personId: string }) => (
  <PageShell layout="center">
    <Empty>
      <EmptyHeader>
        <EmptyTitle>
          <h1>Not in Services yet</h1>
        </EmptyTitle>
        <EmptyDescription>
          Add them to a team or a plan to see their serving history.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <OpenInPlanningCenter personId={personId} />
      </EmptyContent>
    </Empty>
  </PageShell>
);

const isNotInServices = (error: Error): boolean =>
  error instanceof NotFound && error.resource === "services-person";

/** With no name to head the page, a failed read itself links to Planning Center. */
const PersonLoadError = ({
  personId,
  error,
  retrying,
  onRetry,
}: {
  personId: string;
  error: Error;
  retrying: boolean;
  onRetry: () => void;
}) => (
  <PageShell>
    <LoadErrorPage
      title="Couldn't load this person"
      error={error}
      retrying={retrying}
      onRetry={onRetry}
      action={<OpenInPlanningCenter personId={personId} />}
    />
  </PageShell>
);

/**
 * Month paging only changes a search param; the query keeps the page populated while the
 * next month loads.
 */
export const PersonDetailPage = ({
  personId,
  month,
}: {
  personId: string;
  month: string | null;
}) => {
  const { data, error, isFetching, isPlaceholderData, refetch } =
    usePeopleDashboardPerson(personId, month);
  const blockouts = usePersonBlockouts(personId);
  const { rosterPerson, teamPace } = usePersonDashboardContext(personId);
  const orgTimeZone = useOrganizationTimeZone();
  const todayKey = formatCalendarDayInTimeZone(currentDate(), orgTimeZone);
  const rhythm = data?.person.rhythm ?? null;
  const signals = useMemo(
    () => (rhythm === null ? [] : personSignals(rhythm, todayKey, teamPace)),
    [rhythm, teamPace, todayKey]
  );

  const found = data !== undefined;
  useEffect(() => {
    if (found) {
      rememberRecentPerson(personId);
    }
  }, [found, personId]);

  const retry = () => {
    void refetch();
  };
  if (data === undefined) {
    if (error !== null && isNotInServices(error)) {
      return <NotInServices personId={personId} />;
    }
    return error === null ? (
      <PageShell label="Loading person">
        <header className="flex shrink-0 items-center justify-between gap-3">
          <PersonHeaderSkeleton />
          <div className="ml-auto shrink-0">
            <PlanningCenterPersonLink
              personId={personId}
              name={rosterPerson?.name ?? "this person"}
            />
          </div>
        </header>
        <PersonDetailBodySkeleton />
      </PageShell>
    ) : (
      <PersonLoadError
        personId={personId}
        error={error}
        retrying={isFetching}
        onRetry={retry}
      />
    );
  }

  return (
    <PageShell>
      <header className="flex shrink-0 flex-col gap-3">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <PersonHeading
            person={data.person}
            // The roster's team memberships, as the dashboard shows them; else the teams
            // they served on lately.
            teams={rosterPerson?.teams ?? data.person.teams}
          />
          <div className="flex shrink-0 items-center gap-2">
            <SchedulePersonButton
              person={data.person}
              blockouts={blockouts}
              className="max-md:hidden"
            />
            <PlanningCenterPersonLink
              personId={personId}
              name={data.person.name}
            />
          </div>
        </div>
        {/* On its own row on phones, so the name keeps its room. */}
        <SchedulePersonButton
          person={data.person}
          blockouts={blockouts}
          size="default"
          className="md:hidden"
        />
        <LoadingBar
          active={isPlaceholderData && error === null}
          className="-mt-1.5 -mb-1"
        />
      </header>

      {error === null ? null : (
        <LoadErrorAlert
          title="Couldn't refresh this person"
          error={error}
          retrying={isFetching}
          onRetry={retry}
        />
      )}
      <PersonDetailBody
        data={data}
        signals={signals}
        blockouts={blockouts}
        todayKey={todayKey}
        isPlaceholderData={isPlaceholderData}
      />
    </PageShell>
  );
};
