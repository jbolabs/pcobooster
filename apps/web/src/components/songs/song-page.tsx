import type {
  ChordChartArrangement,
  ChordChartSong,
} from "@pcobooster/contracts/http/chord-charts";
import type { SongHistoryEntry } from "@pcobooster/contracts/http/songs";
import {
  chartActionLabel,
  historyDateLabel,
  historyNamesArrangements,
  historyRowDetail,
  planningCenterSongUrl,
  serviceTypeLabel,
  songCreditParts,
  songNotes,
  splitSongHistory,
  sungInPastYearLabel,
} from "@pcobooster/planning-center-models/song-detail";
import type {
  SongNote,
  SongPageSearch,
  SongPageSelection,
} from "@pcobooster/planning-center-models/song-detail";
import type { KeyOption } from "@pcobooster/planning-center-models/types";
import { Link } from "@tanstack/react-router";
import { CalendarDays, FileMusic, ListMusic, NotebookText } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { PageShell } from "@/components/page-shell";
import { AddKeyButton } from "@/components/songs/add-key-button";
import { AddToPlanButton } from "@/components/songs/add-to-plan-button";
import { ArrangementStats } from "@/components/songs/arrangement-stats";
import { ChordChartCreateDialog } from "@/components/songs/chord-chart-create-dialog";
import { ClickButton } from "@/components/songs/click-button";
import {
  ArrangementPicker,
  KeyTabs,
  useSongSelection,
} from "@/components/songs/song-arrangement-controls";
import {
  PlanningCenterLink,
  RowGroup,
  RowsSkeleton,
  SectionCard,
} from "@/components/songs/song-card";
import { FilesCard } from "@/components/songs/song-files-card";
import { SongLoadError } from "@/components/songs/song-load-error";
import { SongPageHeader } from "@/components/songs/song-page-header";
import {
  SongBodySkeleton,
  SongPageLayout,
} from "@/components/songs/songs-skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Item } from "@/components/ui/item";
import { useChordChartEditAccess } from "@/hooks/use-chord-chart-access";
import { useShownSong, useSongTitle } from "@/hooks/use-chord-chart-song";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePageTitle } from "@/hooks/use-page-title";
import { useSongAttachments } from "@/hooks/use-song-attachments";
import { useSongHistory } from "@/hooks/use-song-history";
import { currentDate } from "@/lib/clock";
import { readFailureOf } from "@/lib/load-failure";
import { rememberRecentSong } from "@/lib/recent-songs";

/** Plans ahead shown before "Show all". */
const UPCOMING_PREVIEW_ROWS = 3;
/** Past plans shown before "Show all". */
const PAST_PREVIEW_ROWS = 5;

/** "Chart in G": the song's main action, to Planning Center's chart in the chosen key. */
const ChartLink = ({
  songId,
  arrangementId,
  chartKey,
  size,
  className,
}: {
  songId: string;
  arrangementId: string;
  chartKey: KeyOption | null;
  size: "sm" | "default";
  className: string;
}) => (
  <Link
    to="/songs/$songId/chart"
    params={{ songId }}
    search={{ arrangement: arrangementId, key: chartKey?.id }}
    className={buttonVariants({ size, className })}
  >
    <FileMusic aria-hidden />
    {chartActionLabel(chartKey)}
  </Link>
);

/** The arrangement's sections in order; one without a sequence takes no room. */
const SequenceCard = ({ sections }: { sections: readonly string[] }) =>
  sections.length === 0 ? null : (
    <SectionCard label="Sequence" icon={ListMusic}>
      <ol className="flex flex-wrap gap-1 px-3.5 py-3">
        {sections.map((section, index) => (
          // Sections repeat ("C" three times), so the position names each.
          // oxlint-disable-next-line react/no-array-index-key, react-doctor/no-array-index-as-key -- the sequence is fixed and positional
          <li key={`${index}-${section}`}>
            <Badge variant="secondary">{section}</Badge>
          </li>
        ))}
      </ol>
    </SectionCard>
  );

/** Reports whether `text` runs past its clamp, now and whenever its size changes. */
const observeOverflow = (
  text: HTMLElement,
  onOverflow: (overflows: boolean) => void
): (() => void) => {
  const observer = new ResizeObserver(() => {
    onOverflow(text.scrollHeight > text.clientHeight + 1);
  });
  observer.observe(text);
  return () => {
    observer.disconnect();
  };
};

/** A note clamped to four lines, with "More" when it runs longer. */
const NoteText = ({ note }: { note: SongNote }) => {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  // Measured again whenever the width changes, such as a phone turning.
  useLayoutEffect(() => {
    const text = textRef.current;
    return text === null || expanded
      ? undefined
      : observeOverflow(text, setOverflows);
  }, [expanded]);
  return (
    <div className="flex flex-col items-start px-3.5 py-3">
      <p
        ref={textRef}
        className={
          expanded
            ? "text-sm wrap-anywhere whitespace-pre-wrap"
            : "line-clamp-4 text-sm wrap-anywhere whitespace-pre-wrap"
        }
      >
        {note.text}
      </p>
      {overflows || expanded ? (
        <Button
          variant="link"
          size="xs"
          className="-ml-2.5"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded((current) => !current);
          }}
        >
          {expanded ? "Less" : "More"}
        </Button>
      ) : null}
    </div>
  );
};

/** The arrangement's notes (band directions), then the song's; none takes no room. */
const NoteCards = ({
  arrangement,
  song,
}: {
  arrangement: ChordChartArrangement;
  song: ChordChartSong;
}) =>
  songNotes(arrangement, song).map((note) => (
    // Keyed by the text too, so new text is measured afresh.
    <SectionCard
      key={`${note.source}-${note.text}`}
      label={`${note.source} notes`}
      icon={NotebookText}
    >
      <NoteText note={note} />
    </SectionCard>
  ));

/** A song without arrangements: one line, and a way to add one here or in Planning Center. */
const NoArrangements = ({
  songId,
  onCreate,
}: {
  songId: string;
  /** Absent for people who can't create one. */
  onCreate: (() => void) | undefined;
}) => (
  <div className="flex flex-col items-start gap-3">
    <p className="text-muted-foreground text-sm">
      No arrangements yet ·{" "}
      <PlanningCenterLink href={planningCenterSongUrl(songId)}>
        Open in Planning Center
      </PlanningCenterLink>
    </p>
    {onCreate === undefined ? null : (
      <Button size="sm" onClick={onCreate}>
        Create arrangement
      </Button>
    )}
  </div>
);

const ScheduleRow = ({
  entry,
  detail,
  now,
  timeZone,
}: {
  entry: SongHistoryEntry;
  detail: string | null;
  now: Date;
  timeZone: string;
}) => {
  const content = (
    <>
      <span className="w-24 shrink-0 tabular-nums">
        {historyDateLabel(entry.sortDate, now, timeZone)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">
          {serviceTypeLabel(entry.serviceTypeName)}
        </span>
        {detail === null ? null : (
          // The arrangement (when the history spans several) gets its own line, so it shows.
          <span className="text-muted-foreground block truncate text-xs">
            {detail}
          </span>
        )}
      </span>
      {entry.startingKey === null ? null : (
        <span className="w-10 text-right font-semibold">
          {entry.startingKey}
        </span>
      )}
    </>
  );
  if (entry.planId === null || entry.serviceTypeId === null) {
    return <Item size="flush">{content}</Item>;
  }
  return (
    <Item
      size="flush"
      render={
        <Link
          to="/services/$serviceTypeId/plans/$planId/$view"
          params={{
            serviceTypeId: entry.serviceTypeId,
            planId: entry.planId,
            view: "plan",
          }}
        />
      }
    >
      {content}
    </Item>
  );
};

const scheduleRowKey = (entry: SongHistoryEntry) =>
  `${entry.planId ?? entry.serviceTypeName}-${entry.sortDate.toISOString()}`;

/** The plans the song is on: those ahead, then the past year's. */
const ScheduleCard = ({
  songId,
  now,
  action,
}: {
  songId: string;
  now: Date;
  action?: ReactNode;
}) => {
  const history = useSongHistory(songId);
  const timeZone = useOrganizationTimeZone();
  let body: ReactNode = <RowsSkeleton label="Loading schedule" />;
  let summary: string | undefined;
  const failure = readFailureOf([history]);
  if (failure !== null) {
    body = (
      <div className="px-3.5 py-3">
        <InlineRetry label="Couldn’t load history." failure={failure} />
      </div>
    );
  } else if (history.data !== undefined) {
    const { entries, truncated } = history.data;
    const { upcoming, past } = splitSongHistory(entries, now);
    const namesArrangement = historyNamesArrangements(entries);
    const lists = [
      { label: "Upcoming", rows: upcoming, previewRows: UPCOMING_PREVIEW_ROWS },
      { label: "Past year", rows: past, previewRows: PAST_PREVIEW_ROWS },
    ].filter((list) => list.rows.length > 0);
    summary =
      lists.length === 0
        ? undefined
        : sungInPastYearLabel(entries, now, truncated);
    body =
      lists.length === 0 ? (
        <p className="text-muted-foreground px-3.5 py-3 text-sm">
          Not on a plan in the past year.
        </p>
      ) : (
        <div className="divide-border/60 flex flex-col divide-y">
          {lists.map((list) => (
            <RowGroup
              key={list.label}
              label={list.label}
              rows={list.rows}
              previewRows={list.previewRows}
              rowKey={scheduleRowKey}
              renderRow={(entry) => (
                <ScheduleRow
                  entry={entry}
                  detail={historyRowDetail(entry, namesArrangement)}
                  now={now}
                  timeZone={timeZone}
                />
              )}
            />
          ))}
        </div>
      );
  }
  return (
    <SectionCard
      label="Schedule"
      icon={CalendarDays}
      summary={summary}
      action={action}
    >
      {body}
    </SectionCard>
  );
};

/**
 * Everything under the title. The arrangement and key picked first scope what follows them
 * (the chart, the numbers, the files, the notes); the schedule covers every arrangement.
 */
const SongBody = ({
  song,
  selection,
  show,
  onCreate,
  now,
}: {
  song: ChordChartSong;
  selection: SongPageSelection<ChordChartArrangement>;
  show: (search: SongPageSearch) => void;
  /** Starts a new arrangement; absent for people who can't edit songs. */
  onCreate: (() => void) | undefined;
  now: Date;
}) => {
  const { arrangement, key: chartKey } = selection;
  if (arrangement === null) {
    return (
      <SongPageLayout
        main={
          <>
            <NoArrangements songId={song.id} onCreate={onCreate} />
            <ScheduleCard songId={song.id} now={now} />
          </>
        }
        rail={null}
      />
    );
  }
  const hasRail =
    arrangement.sequence.length > 0 || songNotes(arrangement, song).length > 0;
  // Beside the pickers where they have room, and beside the chart on phones.
  const clickButton = <ClickButton arrangement={arrangement} size="default" />;
  return (
    <>
      <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-2">
        <ArrangementPicker
          arrangements={selection.arrangements}
          arrangement={arrangement}
          onShow={show}
          onCreate={onCreate}
        />
        <KeyTabs
          arrangement={arrangement}
          keyId={chartKey?.id ?? null}
          onShow={show}
        />
        {onCreate === undefined || arrangement.archived ? null : (
          <AddKeyButton
            key={arrangement.id}
            songId={song.id}
            arrangement={arrangement}
            onAdded={(added) => {
              show({ arrangement: arrangement.id, key: added.id });
            }}
          />
        )}
        <div className="max-md:hidden">{clickButton}</div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 md:hidden">
        <ChartLink
          songId={song.id}
          arrangementId={arrangement.id}
          chartKey={chartKey}
          size="default"
          className="flex-1"
        />
        {clickButton}
      </div>
      <SongPageLayout
        main={
          <>
            <ArrangementStats
              songId={song.id}
              arrangement={arrangement}
              chartKey={chartKey}
            />
            <FilesCard
              key={arrangement.id}
              songId={song.id}
              arrangement={arrangement}
              chartKey={chartKey}
            />
            <ScheduleCard
              songId={song.id}
              now={now}
              action={
                <AddToPlanButton
                  song={song}
                  arrangement={arrangement}
                  chartKey={chartKey}
                  now={now}
                />
              }
            />
          </>
        }
        rail={
          hasRail ? (
            <>
              <SequenceCard sections={arrangement.sequence} />
              <NoteCards arrangement={arrangement} song={song} />
            </>
          ) : null
        }
      />
    </>
  );
};

/**
 * A song as Planning Center has it, laid out as a person's page is. Facts only; nothing here
 * ranks or suggests a song.
 */
export const SongPage = ({
  songId,
  search,
}: {
  songId: string;
  search: SongPageSearch;
}) => {
  const chart = useShownSong(songId);
  usePageTitle(useSongTitle(songId));
  // The cards read these once the song shows; starting them here loads everything at once.
  useSongHistory(songId);
  useSongAttachments(songId, search.arrangement ?? null);
  const { selection, show } = useSongSelection(
    songId,
    "/songs/$songId",
    chart.data?.arrangements,
    search,
    { current: !chart.isPlaceholderData }
  );
  // One "now" per visit, so "last" and "next" don't move under the reader.
  const now = useMemo(() => currentDate(), []);
  const canCreate = useChordChartEditAccess() === "editor";
  const [createOpen, setCreateOpen] = useState(false);
  const startCreate = canCreate
    ? () => {
        setCreateOpen(true);
      }
    : undefined;

  useEffect(() => {
    if (chart.data !== undefined && !chart.isPlaceholderData) {
      rememberRecentSong(chart.data.song);
    }
  }, [chart.data, chart.isPlaceholderData]);

  if (chart.data === undefined && chart.error !== null) {
    return (
      <SongLoadError
        error={chart.error}
        retrying={chart.isFetching}
        onRetry={() => {
          void chart.refetch();
        }}
      />
    );
  }

  const song = chart.data?.song ?? null;
  const arrangement = selection?.arrangement ?? null;
  return (
    <PageShell>
      <SongPageHeader
        songId={songId}
        title={song?.title ?? null}
        credits={song === null ? [] : songCreditParts(song)}
        action={
          arrangement === null ? null : (
            <ChartLink
              songId={songId}
              arrangementId={arrangement.id}
              chartKey={selection?.key ?? null}
              size="sm"
              className="max-md:hidden"
            />
          )
        }
      />
      {song === null || selection === null ? (
        <SongBodySkeleton />
      ) : (
        <SongBody
          song={song}
          selection={selection}
          show={show}
          onCreate={startCreate}
          now={now}
        />
      )}
      {canCreate ? (
        <ChordChartCreateDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          songId={songId}
          copyOf={null}
          onCreated={(created) => {
            show({ arrangement: created.id, key: created.keys[0]?.id });
          }}
        />
      ) : null}
    </PageShell>
  );
};
