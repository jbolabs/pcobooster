import type { PlanNoteCategory } from "@pcobooster/contracts/http/catalog";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  briefClockLabel,
  briefOrder,
  briefStartLabel,
  briefTeams,
  briefText,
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
} from "@pcobooster/planning-center-models/plan-overview";
import { keyTransitions } from "@pcobooster/planning-center-models/plan-set-insights";
import type { KeyTransition } from "@pcobooster/planning-center-models/plan-set-insights";
import { rehearsalLines } from "@pcobooster/planning-center-models/rehearse-first";
import type { Rehearsal } from "@pcobooster/planning-center-models/rehearse-first";
import {
  itemChangeNote,
  removedSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import {
  removedTimeNotes,
  timeChangeNote,
} from "@pcobooster/planning-center-models/seen-times";
import type { SeenTimes } from "@pcobooster/planning-center-models/seen-times";
import type {
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { Link } from "@tanstack/react-router";
import {
  Check,
  Clock3,
  Copy,
  ListMusic,
  Printer,
  UsersRound,
} from "lucide-react";
import { Fragment, useState } from "react";
import type { ReactNode } from "react";

import { PageScrollArea } from "@/components/page-shell";
import { PrintedPages } from "@/components/printed-pages";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import type { ReadQueryState } from "@/components/query-data-boundary";
import { ItemLeaders } from "@/components/schedule/item-leaders";
import { KeyTransitionPopover } from "@/components/schedule/key-transition-popover";
import { PlanNotes, PlanNotesPanel } from "@/components/schedule/plan-notes";
import type { PlanRef } from "@/components/schedule/plan-overview-cards";
import {
  RehearseList,
  RehearsePanel,
} from "@/components/schedule/rehearse-first";
import { SongSheet } from "@/components/schedule/set-pages";
import { TeamNotes } from "@/components/schedule/team-notes";
import { NewSongMark } from "@/components/songs/new-song-mark";
import { RemovedSongs } from "@/components/songs/removed-songs";
import { SongLink } from "@/components/songs/song-link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Panel,
  PanelBody,
  PanelHeading,
  PanelSection,
} from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import { useCopyText } from "@/hooks/use-copy-text";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useOwnSongNotes } from "@/hooks/use-own-song-notes";
import { usePlanItems } from "@/hooks/use-plan-items";
import { usePlanNotes } from "@/hooks/use-plan-notes";
import { useSeenSongs } from "@/hooks/use-seen-songs";
import { useSeenTimes } from "@/hooks/use-seen-times";
import { useSetCharts } from "@/hooks/use-set-charts";
import { usePlanNewSongs } from "@/hooks/use-song-histories";
import { useRehearseFirst } from "@/hooks/use-song-newcomers";
import { ReplayMask } from "@/lib/replay-mask";
import { isUpcoming } from "@/lib/schedule/upcoming";
import { cn } from "@/lib/utils";

/** Names the plan on paper, where the page's own header isn't printed. */
export interface BriefHeading {
  title: string;
  detail: string;
}

const NO_ITEMS: readonly PlanItem[] = [];

/** Where the brief is read: in panels like the plan's other views, or as plain type on paper. */
type Surface = "screen" | "paper";

const Section = ({
  title,
  detail = null,
  children,
}: {
  title: string;
  detail?: string | null;
  children: ReactNode;
}) => (
  <section className="flex min-w-0 flex-col gap-2">
    <h2 className="flex min-h-8 items-center gap-2 text-base font-semibold tracking-tight">
      {title}
      {detail === null ? null : (
        <span className="text-muted-foreground text-sm font-normal tracking-normal">
          {detail}
        </span>
      )}
    </h2>
    {children}
  </section>
);

/** `row` takes the place of a panel's rows, which bring their own padding. */
const Nothing = ({
  children,
  row = false,
}: {
  children: ReactNode;
  row?: boolean;
}) => (
  <p className={cn("text-muted-foreground text-sm", row && "px-3.5 py-3")}>
    {children}
  </p>
);

/** Names a run of rows: a tinted band across the panel, or small capitals on paper. */
const groupTitleClassName: Record<Surface, string> = {
  screen: "bg-muted/40 px-3.5 py-2 text-sm font-semibold",
  paper: "text-xs font-semibold tracking-wide uppercase",
};

const skeletonRows = ["a", "b", "c", "d", "e"];

const RowsSkeleton = () => (
  <div className="flex flex-col gap-4 px-3.5 py-3.5" aria-hidden>
    {skeletonRows.map((row) => (
      <Skeleton key={row} variant="text" className="h-4 w-full" />
    ))}
  </div>
);

const ChangedTime = ({ note }: { note: string | null }) =>
  note === null ? null : (
    <span className="text-status-scheduled block text-xs">{note}</span>
  );

const Times = ({
  times,
  seen,
}: {
  times: readonly BriefTime[];
  /** What changed since the reader last looked; never on paper. */
  seen?: SeenTimes;
}) => {
  const timeZone = useOrganizationTimeZone();
  if (times.length === 0) {
    return <Nothing>No times yet</Nothing>;
  }
  const days = Map.groupBy(times, ({ startsAt }) =>
    formatCalendarDateLabel(startsAt, timeZone, "weekdayMonthDay")
  );
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
      {[...days].map(([day, dayTimes]) => (
        <Fragment key={day}>
          {days.size === 1 ? null : (
            <div className="text-muted-foreground col-span-full pt-2 text-xs font-medium first:pt-0">
              {day}
            </div>
          )}
          <dl className="col-span-full grid grid-cols-subgrid gap-y-1">
            {dayTimes.map((time) => (
              <div
                key={time.id}
                className="col-span-full grid grid-cols-subgrid"
              >
                <dt className="font-medium tabular-nums">
                  {formatTimeOfDay(time.startsAt, timeZone)}
                </dt>
                <dd>
                  {time.name}
                  <ChangedTime
                    note={timeChangeNote(seen?.[time.id], timeZone)}
                  />
                  {time.called.length === 0 ? null : (
                    <span className="text-muted-foreground block text-xs">
                      {time.called.join(", ")}
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </Fragment>
      ))}
    </div>
  );
};

/** The times on screen, with what changed since the reader last looked. */
const ScreenTimes = ({
  times,
  groups,
  planId,
}: {
  times: readonly PlanTime[];
  groups: readonly TeamPositionGroup[];
  planId: string;
}) => {
  const timeZone = useOrganizationTimeZone();
  const seen = useSeenTimes(planId, times, { shown: true });
  return (
    <>
      <Times times={briefTimes(times, groups)} seen={seen} />
      {removedTimeNotes(seen, timeZone).map(({ id, text }) => (
        <ChangedTime key={id} note={text} />
      ))}
    </>
  );
};

/**
 * A song opens in Practice, where its chart and recordings are, or on its song page in the
 * plan's key while Practice is off.
 */
const ItemTitle = ({ item, plan }: { item: BriefItem; plan: PlanRef }) => {
  const practiceEnabled = useFeatureEnabled("practice");
  if (item.kind === "song" && practiceEnabled) {
    return (
      <Link
        to="/services/$serviceTypeId/plans/$planId/$view"
        params={{ ...plan, view: "practice" }}
        search={{ item: item.id }}
        className="underline-offset-4 hover:underline"
      >
        {item.title}
      </Link>
    );
  }
  return item.song === null ? (
    item.title
  ) : (
    <SongLink
      songId={item.song.id}
      arrangementId={item.song.arrangementId}
      keyId={item.song.keyId}
    >
      {item.title}
    </SongLink>
  );
};

/** A hard key change, with ideas for it behind it on screen. */
const KeyChange = ({
  note,
  transition,
}: {
  note: string | null;
  transition: KeyTransition | null;
}) => {
  if (note === null) {
    return null;
  }
  return transition === null ? (
    <p className="text-status-scheduled text-xs">{note}</p>
  ) : (
    <span className="-ml-2.5 self-start">
      <KeyTransitionPopover labeled transition={transition} />
    </span>
  );
};

const OrderItem = ({
  item,
  plan,
  change,
  isNew,
  ownNote,
  transition,
  chartMissing,
  surface,
}: {
  item: BriefItem;
  plan: PlanRef;
  /** "Now in A, was G", when the song changed since the reader last looked. */
  change: string | null;
  /** Whether the church hasn't sung it in the past year. */
  isNew: boolean;
  /** "You last did this in G, Oct 4", or that it is the reader's first time. */
  ownNote: string | null;
  /** The key change into the song, to open ideas for it; null on paper, which only names it. */
  transition: KeyTransition | null;
  chartMissing: boolean;
  surface: Surface;
}) => {
  const timeZone = useOrganizationTimeZone();
  if (item.kind === "header") {
    return (
      <li
        className={cn(
          "col-span-full",
          groupTitleClassName[surface],
          surface === "paper" && "pt-3 first:pt-0"
        )}
      >
        {item.title}
      </li>
    );
  }
  return (
    <li
      className={cn(
        "col-span-full grid break-inside-avoid grid-cols-subgrid text-sm",
        surface === "screen" && "px-3.5 py-2.5"
      )}
    >
      <span className="text-muted-foreground tabular-nums">
        {briefStartLabel(item, timeZone)}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5 max-[19rem]:order-last max-[19rem]:col-span-full">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">
            <ItemTitle item={item} plan={plan} />
          </span>
          {isNew ? <NewSongMark /> : null}
          {item.key === null ? null : (
            <span className="font-semibold">{item.key}</span>
          )}
          {item.arrangement === "" ? null : (
            <span className="text-muted-foreground text-xs">
              {item.arrangement}
            </span>
          )}
          <ItemLeaders leaders={item.leaders} className="text-xs" />
        </p>
        {change === null ? null : (
          <p className="text-status-scheduled text-xs">{change}</p>
        )}
        {ownNote === null ? null : (
          <p className="text-muted-foreground text-xs">{ownNote}</p>
        )}
        <KeyChange note={item.keyChange} transition={transition} />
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
      <span className="text-muted-foreground text-right tabular-nums max-[19rem]:col-start-3">
        {item.length === null ? null : formatDuration(item.length)}
      </span>
    </li>
  );
};

const Order = ({
  items,
  plan,
  surface,
  missingCharts,
  changes,
  newSongs,
  ownNotes,
  transitions,
}: {
  items: readonly BriefItem[];
  plan: PlanRef;
  surface: Surface;
  /** On paper with the charts behind it: the songs whose chart couldn't come along. */
  missingCharts?: ReadonlySet<string>;
  /** What changed since the reader last looked, by item; never on paper. */
  changes?: ReadonlyMap<string, string>;
  /** The songs new to the church, by item; never on paper, which goes to other people. */
  newSongs?: ReadonlySet<string>;
  /** What a song is to the reader, by item; never on paper either. */
  ownNotes?: ReadonlyMap<string, string>;
  /** The key change into each song, by item; never on paper, where nothing opens. */
  transitions?: ReadonlyMap<string, KeyTransition>;
}) =>
  items.length === 0 ? (
    <Nothing row={surface === "screen"}>Nothing in the order yet</Nothing>
  ) : (
    <ol
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-4",
        surface === "screen" ? "divide-border/60 divide-y" : "gap-y-2"
      )}
    >
      {items.map((item) => (
        <OrderItem
          key={item.id}
          item={item}
          plan={plan}
          surface={surface}
          change={changes?.get(item.id) ?? null}
          isNew={newSongs?.has(item.id) === true}
          ownNote={ownNotes?.get(item.id) ?? null}
          transition={transitions?.get(item.id) ?? null}
          chartMissing={missingCharts?.has(item.id) === true}
        />
      ))}
    </ol>
  );

/** The order on screen, with what changed since the reader last looked and what is new. */
const ScreenOrder = ({
  items,
  briefItems,
  plan,
  planDate,
}: {
  items: readonly PlanItem[];
  briefItems: readonly BriefItem[];
  plan: PlanRef;
  planDate: Date | null;
}) => {
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLDivElement>();
  const newSongs = usePlanNewSongs(items, planDate, beenOnScreen);
  const ownNotes = useOwnSongNotes(
    items,
    beenOnScreen && planDate !== null && isUpcoming(planDate.toISOString())
  );
  const seen = useSeenSongs(plan.serviceTypeId, plan.planId, beenOnScreen);
  const transitions = new Map(
    keyTransitions(items.toSorted((a, b) => a.sequence - b.sequence)).map(
      (transition) => [transition.toItemId, transition]
    )
  );
  const changes = new Map(
    items.flatMap((item): [string, string][] => {
      const note = itemChangeNote(item, seen);
      return note === null ? [] : [[item.id, note]];
    })
  );
  return (
    <div ref={ref}>
      <Order
        items={briefItems}
        plan={plan}
        surface="screen"
        changes={changes}
        newSongs={newSongs}
        ownNotes={ownNotes}
        transitions={transitions}
      />
      <RemovedSongs
        songs={removedSongs(seen)}
        className="border-border/60 border-t px-3.5 py-2.5"
      />
    </div>
  );
};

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
        <span className="text-status-declined block">
          {position.openCount === 1 ? "Open" : `${position.openCount} open`}
        </span>
      )}
    </dd>
  </div>
);

const Teams = ({
  teams,
  surface,
}: {
  teams: readonly BriefTeam[];
  surface: Surface;
}) =>
  teams.length === 0 ? (
    <Nothing row={surface === "screen"}>No one is scheduled yet</Nothing>
  ) : (
    <div
      className={cn(
        "flex flex-col",
        surface === "screen" ? "divide-border/60 divide-y" : "gap-4"
      )}
    >
      {teams.map((team) => (
        <div key={team.id} className="break-inside-avoid text-sm">
          <h3
            className={cn(
              groupTitleClassName[surface],
              surface === "screen" ? "border-border/60 border-b" : "mb-1"
            )}
          >
            {team.name}
          </h3>
          <dl
            className={cn(
              "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4",
              surface === "screen" ? "gap-y-2 px-3.5 py-3" : "gap-y-1"
            )}
          >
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
  <Panel>
    <PanelHeading icon={<UsersRound />} title="Team" />
    <PanelBody>
      <QueryDataBoundary query={query} title="Couldn’t load the team">
        {query.data === undefined ? (
          <RowsSkeleton />
        ) : (
          <Teams teams={briefTeams(query.data)} surface="screen" />
        )}
      </QueryDataBoundary>
    </PanelBody>
  </Panel>
);

const NotesSection = ({
  query,
}: {
  query: ReadQueryState<PlanNoteCategory[]>;
}) => {
  const categories = query.data ?? [];
  return query.error === null && categories.length === 0 ? null : (
    <PlanNotesPanel>
      <QueryDataBoundary query={query} title="Couldn’t load notes">
        {categories.length === 0 ? null : (
          <PlanNotes categories={categories} surface="screen" />
        )}
      </QueryDataBoundary>
    </PlanNotesPanel>
  );
};

interface BriefData {
  items: readonly PlanItem[];
  times: readonly PlanTime[];
  groups: readonly TeamPositionGroup[];
  /** Null when they couldn’t be read, which the paper says, so it never looks like none. */
  notes: readonly PlanNoteCategory[] | null;
  rehearsal: Rehearsal | null;
}

/** The brief laid out for one sheet of paper. */
const PaperBrief = ({
  heading,
  plan,
  data: { items, times, groups, notes, rehearsal },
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
        {/* The order is usually the shorter column, so notes under it keep the brief on one page. */}
        <div className="flex min-w-0 flex-col gap-4">
          <Section
            title="Order"
            detail={briefClockLabel(items, times, timeZone)}
          >
            <Order
              items={briefOrder(items, times, groups)}
              plan={plan}
              surface="paper"
              missingCharts={missingCharts}
            />
          </Section>
          {notes?.length === 0 ? null : (
            <Section title="Notes">
              {notes === null ? (
                <Nothing>Couldn’t load the notes</Nothing>
              ) : (
                <PlanNotes categories={notes} surface="paper" />
              )}
            </Section>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Section title="Times">
            <Times times={briefTimes(times, groups)} />
          </Section>
          {rehearsal === null ? null : (
            <Section title="Rehearse first">
              <RehearseList rehearsal={rehearsal} surface="paper" />
            </Section>
          )}
          <Section title="Team">
            <Teams teams={briefTeams(groups)} surface="paper" />
          </Section>
        </div>
      </div>
    </section>
  );
};

/** Copies the times, songs, and team as plain text, ready for a group chat. */
const CopyBrief = ({
  heading,
  data: { items, times, groups, rehearsal },
}: {
  heading: BriefHeading;
  data: BriefData;
}) => {
  const timeZone = useOrganizationTimeZone();
  const { copied, copy } = useCopyText("Your browser blocked copying.");
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => {
        void copy(
          briefText(
            heading,
            items,
            times,
            groups,
            timeZone,
            rehearsal === null ? [] : rehearsalLines(rehearsal)
          )
        );
      }}
    >
      {copied ? <Check /> : <Copy />}
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </Button>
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
  planDate,
  heading,
  teamPositionsQuery,
  planTimesQuery,
}: PlanRef & {
  /** Null until the plan has loaded. */
  planDate: Date | null;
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
  const rehearsal = useRehearseFirst({
    serviceTypeId,
    planDate,
    items: items ?? NO_ITEMS,
    groups,
    times,
  });
  const notesQuery = usePlanNotes(serviceTypeId, planId);
  const notes =
    notesQuery.data ?? (notesQuery.error === null ? undefined : null);
  return (
    <PageScrollArea>
      <div className="@container">
        <div className="grid grid-cols-1 items-start gap-3 pt-1 @3xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-3 @3xl:order-last">
            <Panel>
              <PanelHeading icon={<Clock3 />} title="Times" />
              <PanelBody>
                <QueryDataBoundary
                  query={planTimesQuery}
                  title="Couldn’t load times"
                >
                  {times === undefined ? (
                    <RowsSkeleton />
                  ) : (
                    <PanelSection>
                      <ScreenTimes
                        times={times}
                        groups={groups ?? []}
                        planId={planId}
                      />
                    </PanelSection>
                  )}
                </QueryDataBoundary>
              </PanelBody>
            </Panel>
            <div className="empty:hidden @max-3xl:hidden">
              <RehearsePanel rehearsal={rehearsal} />
            </div>
            <NotesSection query={notesQuery} />
            <div className="@max-3xl:hidden">
              <TeamSection query={teamPositionsQuery} />
            </div>
          </div>
          <Panel>
            <PanelHeading
              icon={<ListMusic />}
              title="Order"
              summary={
                briefClockLabel(items ?? [], times ?? [], timeZone) ?? undefined
              }
              action={
                heading !== null &&
                items !== undefined &&
                times !== undefined &&
                groups !== undefined &&
                notes !== undefined ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <CopyBrief
                      heading={heading}
                      data={{ items, times, groups, notes, rehearsal }}
                    />
                    <PrintBrief
                      heading={heading}
                      plan={plan}
                      data={{ items, times, groups, notes, rehearsal }}
                    />
                  </div>
                ) : undefined
              }
            />
            <PanelBody>
              <QueryDataBoundary
                query={planItemsQuery}
                title="Couldn’t load the order"
              >
                {items === undefined ? (
                  <RowsSkeleton />
                ) : (
                  <ScreenOrder
                    key={planId}
                    items={items}
                    briefItems={briefOrder(items, times ?? [], groups)}
                    plan={plan}
                    planDate={planDate}
                  />
                )}
              </QueryDataBoundary>
            </PanelBody>
          </Panel>
          {/* Read after the page, so on a phone it comes under the order rather than pushing it down. */}
          <div className="flex min-w-0 flex-col gap-3 @3xl:hidden">
            <RehearsePanel rehearsal={rehearsal} />
            <TeamSection query={teamPositionsQuery} />
          </div>
        </div>
      </div>
    </PageScrollArea>
  );
};
