import { NotFound } from "@pcobooster/contracts/faults/not-found";
import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { planningCenterPersonUrl } from "@pcobooster/planning-center-models/planning-center-person-url";
import { ExternalLink } from "lucide-react";
import { useMemo } from "react";

import { LoadErrorAlert, LoadErrorPage } from "@/components/load-error";
import { PageShell } from "@/components/page-shell";
import {
  PersonDetailBody,
  PersonDetailBodySkeleton,
} from "@/components/people/detail-body";
import { PersonAvatar } from "@/components/people/shared-components";
import { buttonVariants } from "@/components/ui/button-variants";
import { HoverLabel } from "@/components/ui/hover-card";
import { LoadingBar } from "@/components/ui/loading-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import {
  usePeopleDashboardPerson,
  usePersonDashboardContext,
} from "@/hooks/use-people-dashboard-person";
import { usePersonBlockouts } from "@/hooks/use-person-blockouts";
import { currentDate } from "@/lib/clock";
import { ReplayMask } from "@/lib/replay-mask";
import { personSignals } from "@/lib/team-health";

const PersonHeaderSkeleton = () => (
  <div className="flex min-w-0 items-center gap-3">
    <Skeleton variant="round" className="size-6 shrink-0" />
    <div className="flex min-w-0 flex-col gap-2">
      <Skeleton variant="control" className="h-6 w-44 md:h-7" />
      <Skeleton variant="text" className="h-3.5 w-64 max-w-full" />
    </div>
  </div>
);

export const PersonDetailPageSkeleton = () => (
  <PageShell label="Loading person" busy>
    <header className="flex shrink-0 items-center justify-between gap-3">
      <PersonHeaderSkeleton />
      <Skeleton variant="control" className="size-8 shrink-0" />
    </header>
    <PersonDetailBodySkeleton />
  </PageShell>
);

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
      <PersonAvatar person={person} />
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

/** A person Planning Center Services has no record of: they are in People only. */
const NotInServices = () => (
  <div
    className="border-border/40 text-muted-foreground flex flex-col gap-1 rounded-lg border px-4 py-8 text-sm"
    aria-live="polite"
  >
    <span className="text-foreground font-medium">Not in Services yet</span>
    <span>
      They’re in Planning Center People but not on a Services team or schedule
      yet, so there’s no serving history to show.
    </span>
  </div>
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
      action={
        <a
          href={planningCenterPersonUrl(personId)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "outline" })}
        >
          Open in Planning Center
        </a>
      }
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

  const retry = () => {
    void refetch();
  };
  if (data === undefined) {
    return error === null || isNotInServices(error) ? (
      <PageShell label={error === null ? "Loading person" : undefined}>
        <header className="flex shrink-0 items-center justify-between gap-3">
          {error === null ? <PersonHeaderSkeleton /> : null}
          <div className="ml-auto shrink-0">
            <PlanningCenterPersonLink
              personId={personId}
              name={rosterPerson?.name ?? "this person"}
            />
          </div>
        </header>
        {error === null ? <PersonDetailBodySkeleton /> : <NotInServices />}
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
          <PlanningCenterPersonLink
            personId={personId}
            name={data.person.name}
          />
        </div>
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
