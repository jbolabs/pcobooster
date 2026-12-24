import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  briefOrder,
  briefTeams,
  briefTimes,
} from "@pcobooster/planning-center-models/plan-brief";
import type {
  BriefItem,
  BriefPosition,
  BriefTeam,
  BriefTime,
} from "@pcobooster/planning-center-models/plan-brief";
import {
  formatDuration,
  formatTimeOfDay,
  summarizeTimes,
} from "@pcobooster/planning-center-models/plan-overview";
import type {
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { Link } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { Fragment, useState } from "react";
import type { ReactNode } from "react";

import { PageScrollArea } from "@/components/page-shell";
import { PrintedPages } from "@/components/printed-pages";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import type { ReadQueryState } from "@/components/query-data-boundary";
import type { PlanRef } from "@/components/schedule/plan-overview-cards";
import { SongSheet } from "@/components/schedule/set-pages";
import { TeamNotes } from "@/components/schedule/team-notes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanItems } from "@/hooks/use-plan-items";
import { useSetCharts } from "@/hooks/use-set-charts";
import { ReplayMask } from "@/lib/replay-mask";

/** Names the plan on paper, where the page's own header isn't printed. */
export interface BriefHeading {
  title: string;
  detail: string;
}

const Section = ({
  title,
  detail = null,
  action,
  children,
}: {
  title: string;
  detail?: string | null;
  action?: ReactNode;
  children: ReactNode;
}) => (
  <section className="flex min-w-0 flex-col gap-2">
    <div className="flex min-h-8 items-center justify-between gap-3">
      <h2 className="text-base font-semibold tracking-tight">
        {title}
        {detail === null ? null : (
          <span className="text-muted-foreground ml-2 text-sm font-normal tracking-normal">
            {detail}
          </span>
        )}
      </h2>
      {action}
    </div>
    {children}
  </section>
);

const Nothing = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground text-sm">{children}</p>
);

const skeletonRows = ["a", "b", "c", "d", "e"];

const RowsSkeleton = () => (
  <div className="flex flex-col gap-3" aria-hidden>
    {skeletonRows.map((row) => (
      <Skeleton key={row} variant="text" className="h-4 w-full" />
    ))}
  </div>
);

const Times = ({ times }: { times: readonly BriefTime[] }) => {
  const timeZone = useOrganizationTimeZone();
  if (times.length === 0) {
    return <Nothing>No times yet</Nothing>;
  }
  const days = Map.groupBy(times, ({ startsAt }) =>
    formatCalendarDateLabel(startsAt, timeZone, "weekdayMonthDay")
  );
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
      {[...days].map(([day, dayTimes]) => (
        <Fragment key={day}>
          {days.size === 1 ? null : (
            <div className="text-muted-foreground col-span-full pt-1 text-xs font-medium first:pt-0">
              {day}
            </div>
          )}
          {dayTimes.map((time) => (
            <div key={time.id} className="col-span-full grid grid-cols-subgrid">
              <dt className="font-medium tabular-nums">
                {formatTimeOfDay(time.startsAt, timeZone)}
              </dt>
              <dd>
                {time.name}
                {time.called.length === 0 ? null : (
                  <span className="text-muted-foreground block text-xs">
                    {time.called.join(", ")}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </Fragment>
      ))}
    </dl>
  );
};

/** A song opens in Practice, where its chart and recordings are. */
const ItemTitle = ({ item, plan }: { item: BriefItem; plan: PlanRef }) => {
  const practiceEnabled = useFeatureEnabled("practice");
  return item.kind === "song" && practiceEnabled ? (
    <Link
      to="/services/$serviceTypeId/plans/$planId/$view"
      params={{ ...plan, view: "practice" }}
      search={{ item: item.id }}
      className="underline-offset-4 hover:underline"
    >
      {item.title}
    </Link>
  ) : (
    item.title
  );
};

const OrderItem = ({
  item,
  plan,
  chartMissing,
}: {
  item: BriefItem;
  plan: PlanRef;
  chartMissing: boolean;
}) => {
  const timeZone = useOrganizationTimeZone();
  if (item.kind === "header") {
    return (
      <li className="col-span-full pt-3 text-xs font-semibold tracking-wide uppercase first:pt-0">
        {item.title}
      </li>
    );
  }
  return (
    <li className="col-span-full grid break-inside-avoid grid-cols-subgrid text-sm">
      <span className="text-muted-foreground tabular-nums">
        {item.startsAt === null
          ? null
          : formatTimeOfDay(item.startsAt, timeZone)}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        {item.keyChange === null ? null : (
          <p className="text-status-scheduled text-xs">{item.keyChange}</p>
        )}
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">
            <ItemTitle item={item} plan={plan} />
          </span>
          {item.key === null ? null : (
            <span className="font-semibold">{item.key}</span>
          )}
          {item.arrangement === "" ? null : (
            <span className="text-muted-foreground text-xs">
              {item.arrangement}
            </span>
          )}
        </p>
        {chartMissing ? (
          <p className="text-status-scheduled text-xs">No chart to print</p>
        ) : null}
        {item.sequence.length === 0 ? null : (
          <p className="text-muted-foreground text-xs">
            {item.sequence.join(", ")}
          </p>
        )}
        {item.description === "" ? null : (
          <p className="text-xs whitespace-pre-line">{item.description}</p>
        )}
        <TeamNotes notes={item.notes} />
      </div>
      <span className="text-muted-foreground text-right tabular-nums">
        {item.length === null ? null : formatDuration(item.length)}
      </span>
    </li>
  );
};

const Order = ({
  items,
  plan,
  missingCharts,
}: {
  items: readonly BriefItem[];
  plan: PlanRef;
  /** On paper with the charts behind it: the songs whose chart couldn't come along. */
  missingCharts?: ReadonlySet<string>;
}) =>
  items.length === 0 ? (
    <Nothing>Nothing in the order yet</Nothing>
  ) : (
    <ol className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-4 gap-y-2">
      {items.map((item) => (
        <OrderItem
          key={item.id}
          item={item}
          plan={plan}
          chartMissing={missingCharts?.has(item.id) === true}
        />
      ))}
    </ol>
  );

const Position = ({ position }: { position: BriefPosition }) => (
  <div className="col-span-full grid grid-cols-subgrid">
    <dt className="text-muted-foreground">{position.name}</dt>
    <dd>
      {position.people.map((person) => (
        <span key={person.id} className="block">
          <ReplayMask className="mr-1.5 inline-block">{person.name}</ReplayMask>
          {person.confirmed ? null : (
            <span className="text-status-scheduled text-xs whitespace-nowrap">
              not confirmed
            </span>
          )}
        </span>
      ))}
      {position.openCount === 0 ? null : (
        <span className="text-status-scheduled block">
          {position.openCount === 1 ? "Open" : `${position.openCount} open`}
        </span>
      )}
    </dd>
  </div>
);

const Teams = ({ teams }: { teams: readonly BriefTeam[] }) =>
  teams.length === 0 ? (
    <Nothing>No one is scheduled yet</Nothing>
  ) : (
    <div className="flex flex-col gap-4">
      {teams.map((team) => (
        <div key={team.id} className="break-inside-avoid text-sm">
          <h3 className="mb-1 text-xs font-semibold tracking-wide uppercase">
            {team.name}
          </h3>
          <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-1">
            {team.positions.map((position) => (
              <Position key={position.id} position={position} />
            ))}
          </dl>
        </div>
      ))}
    </div>
  );

const TeamSection = ({
  query,
}: {
  query: ReadQueryState<TeamPositionGroup[]>;
}) => (
  <Section title="Team">
    <QueryDataBoundary query={query} title="Couldn't load the team">
      {query.data === undefined ? (
        <RowsSkeleton />
      ) : (
        <Teams teams={briefTeams(query.data)} />
      )}
    </QueryDataBoundary>
  </Section>
);

/** Which service the order's clock follows, when the plan has more than one. */
const clockLabel = (
  times: readonly PlanTime[],
  timeZone: string
): string | null => {
  const [first, second] = summarizeTimes(times).times.filter(
    ({ timeType }) => timeType === "service"
  );
  return first === undefined || second === undefined
    ? null
    : `${formatTimeOfDay(first.startsAt, timeZone)} service`;
};

interface BriefData {
  items: readonly PlanItem[];
  times: readonly PlanTime[];
  groups: readonly TeamPositionGroup[];
}

/** The brief laid out for one sheet of paper. */
const PaperBrief = ({
  heading,
  plan,
  data: { items, times, groups },
  missingCharts,
}: {
  heading: BriefHeading;
  plan: PlanRef;
  data: BriefData;
  missingCharts?: ReadonlySet<string>;
}) => {
  const timeZone = useOrganizationTimeZone();
  return (
    <section>
      <header className="mb-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          {heading.title}
        </h1>
        <p className="text-muted-foreground text-sm">{heading.detail}</p>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_17rem] gap-x-8">
        <Section title="Order" detail={clockLabel(times, timeZone)}>
          <Order
            items={briefOrder(items, times)}
            plan={plan}
            missingCharts={missingCharts}
          />
        </Section>
        <div className="flex min-w-0 flex-col gap-4">
          <Section title="Times">
            <Times times={briefTimes(times, groups)} />
          </Section>
          <Section title="Team">
            <Teams teams={briefTeams(groups)} />
          </Section>
        </div>
      </div>
    </section>
  );
};

const PrintBrief = ({
  heading,
  plan,
  data,
}: {
  heading: BriefHeading;
  plan: PlanRef;
  data: BriefData;
}) => {
  const [briefOnly, setBriefOnly] = useState(false);
  const { charts, loading, load, clear } = useSetCharts(data.items);
  const chartsEnabled = useFeatureEnabled("chordCharts");
  const printBrief = () => {
    setBriefOnly(true);
  };
  const buttonContent = (
    <>
      {loading ? <Spinner /> : <Printer />}
      Print
    </>
  );
  return (
    <>
      {chartsEnabled && data.items.some((item) => item.song !== null) ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="sm" disabled={loading} />}
          >
            {buttonContent}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={printBrief}>Brief</DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                void load();
              }}
            >
              Brief and charts
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button variant="ghost" size="sm" onClick={printBrief}>
          {buttonContent}
        </Button>
      )}
      {briefOnly ? (
        <PrintedPages
          onPrinted={() => {
            setBriefOnly(false);
          }}
        >
          <PaperBrief heading={heading} plan={plan} data={data} />
        </PrintedPages>
      ) : null}
      {charts === null ? null : (
        <PrintedPages onPrinted={clear}>
          <PaperBrief
            heading={heading}
            plan={plan}
            data={data}
            missingCharts={
              new Set(
                charts.flatMap(({ item, arrangement }) =>
                  arrangement === null ? [item.id] : []
                )
              )
            }
          />
          {charts.map((chart) => (
            <SongSheet key={chart.item.id} {...chart} />
          ))}
        </PrintedPages>
      )}
    </>
  );
};

/**
 * Everything someone who steps in late to lead needs, read-only and on one page: the times,
 * the order with its keys and cues, and the team.
 */
export const PlanBriefTab = ({
  serviceTypeId,
  planId,
  heading,
  teamPositionsQuery,
  planTimesQuery,
}: PlanRef & {
  heading: BriefHeading | null;
  teamPositionsQuery: ReadQueryState<TeamPositionGroup[]>;
  planTimesQuery: ReadQueryState<PlanTime[]>;
}) => {
  const timeZone = useOrganizationTimeZone();
  const planItemsQuery = usePlanItems(serviceTypeId, planId);
  const plan: PlanRef = { serviceTypeId, planId };
  const { data: items } = planItemsQuery;
  const { data: times } = planTimesQuery;
  const { data: groups } = teamPositionsQuery;
  return (
    <PageScrollArea>
      <div className="pb-safe-4 grid grid-cols-1 gap-x-12 gap-y-8 pt-1 md:grid-cols-[minmax(0,1fr)_20rem] md:pb-6">
        <div className="flex min-w-0 flex-col gap-8 md:order-last">
          <Section title="Times">
            <QueryDataBoundary
              query={planTimesQuery}
              title="Couldn't load times"
            >
              {times === undefined ? (
                <RowsSkeleton />
              ) : (
                <Times times={briefTimes(times, groups ?? [])} />
              )}
            </QueryDataBoundary>
          </Section>
          <div className="max-md:hidden">
            <TeamSection query={teamPositionsQuery} />
          </div>
        </div>
        <Section
          title="Order"
          detail={clockLabel(times ?? [], timeZone)}
          action={
            heading !== null &&
            items !== undefined &&
            times !== undefined &&
            groups !== undefined ? (
              <PrintBrief
                heading={heading}
                plan={plan}
                data={{ items, times, groups }}
              />
            ) : null
          }
        >
          <QueryDataBoundary
            query={planItemsQuery}
            title="Couldn't load the order"
          >
            {items === undefined ? (
              <RowsSkeleton />
            ) : (
              <Order items={briefOrder(items, times ?? [])} plan={plan} />
            )}
          </QueryDataBoundary>
        </Section>
        <div className="md:hidden">
          <TeamSection query={teamPositionsQuery} />
        </div>
      </div>
    </PageScrollArea>
  );
};
