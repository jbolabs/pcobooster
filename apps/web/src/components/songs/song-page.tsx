import type {
  ChordChartArrangement,
  ChordChartSong,
} from "@pcobooster/contracts/http/chord-charts";
import type { SongHistoryEntry } from "@pcobooster/contracts/http/songs";
import {
  chartActionLabel,
  formatLength,
  historyDateLabel,
  historyNamesArrangements,
  historyRowDetail,
  keyContextLabel,
  planningCenterArrangementUrl,
  planningCenterSongUrl,
  serviceTypeLabel,
  songCreditParts,
  songFacts,
  songFileGroups,
  songNotes,
  splitSongHistory,
} from "@pcobooster/planning-center-models/song-detail";
import type {
  SongNote,
  SongPageSearch,
  SongPageSelection,
} from "@pcobooster/planning-center-models/song-detail";
import type { KeyOption } from "@pcobooster/planning-center-models/types";
import { Link } from "@tanstack/react-router";
import {
  AudioLines,
  CalendarDays,
  Clapperboard,
  Clock3,
  ExternalLink,
  File,
  FileMusic,
  FileText,
  Image,
  Link2,
  ListMusic,
  NotebookText,
  Paperclip,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { PageShell } from "@/components/page-shell";
import { AddToPlanButton } from "@/components/songs/add-to-plan-button";
import { ChordChartCreateDialog } from "@/components/songs/chord-chart-create-dialog";
import { ClickButton } from "@/components/songs/click-button";
import {
  ArrangementPicker,
  KeyTabs,
  useSongSelection,
} from "@/components/songs/song-arrangement-controls";
import { SongFileViewer } from "@/components/songs/song-file-viewer";
import { SongLoadError } from "@/components/songs/song-load-error";
import { SongPageHeader } from "@/components/songs/song-page-header";
import {
  SongBodySkeleton,
  SongPageLayout,
} from "@/components/songs/songs-skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Item, ItemMedia } from "@/components/ui/item";
import { Metric } from "@/components/ui/metric";
import {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeading,
} from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { useChordChartEditAccess } from "@/hooks/use-chord-chart-access";
import { useShownSong, useSongTitle } from "@/hooks/use-chord-chart-song";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePageTitle } from "@/hooks/use-page-title";
import {
  useOpenSongAttachment,
  useSongAttachments,
} from "@/hooks/use-song-attachments";
import type { SongAttachment } from "@/hooks/use-song-attachments";
import { useSongHistory } from "@/hooks/use-song-history";
import { currentDate } from "@/lib/clock";
import { rememberRecentSong } from "@/lib/recent-songs";

/** Plans ahead shown before "Show all". */
const UPCOMING_PREVIEW_ROWS = 3;
/** Past plans shown before "Show all". */
const PAST_PREVIEW_ROWS = 5;
/** Files shown before "Show all", so a key's stems don't push the schedule off the screen. */
const FILE_PREVIEW_ROWS = 6;
/** What a number shows when Planning Center doesn't set it, as on a person's page. */
const UNSET = "-";

/** One line saying a section didn't load, with a way to try again. */
const SectionRetry = ({
  message,
  busy,
  onRetry,
}: {
  message: string;
  busy: boolean;
  onRetry: () => void;
}) => (
  <div className="text-muted-foreground flex items-center gap-3 px-3.5 py-3 text-sm">
    <span>{message}</span>
    <Button variant="outline" size="sm" disabled={busy} onClick={onRetry}>
      Try again
    </Button>
  </div>
);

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

/** One of the page's cards (Files, Schedule, Rotation, a note), titled as a person's are. */
const SectionCard = ({
  label,
  icon: Icon,
  action,
  children,
}: {
  label: string;
  icon: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
}) => (
  <Panel aria-label={label}>
    <PanelHeading icon={<Icon />} title={label} action={action} />
    <PanelBody>{children}</PanelBody>
  </Panel>
);

const ROW_SKELETONS = ["first", "second", "third"];

const RowsSkeleton = ({ label }: { label: string }) => (
  <output
    className="flex flex-col gap-3 px-3.5 py-3.5"
    aria-busy
    aria-label={label}
  >
    {ROW_SKELETONS.map((row) => (
      <Skeleton key={row} variant="text" className="h-3.5 w-48 max-w-full" />
    ))}
  </output>
);

/** Key, tempo, meter, and length, always all four, so arrangements read the same way. */
const ArrangementStats = ({
  arrangement,
  chartKey,
}: {
  arrangement: ChordChartArrangement;
  chartKey: KeyOption | null;
}) => {
  const meter = arrangement.meter?.trim() ?? "";
  const length =
    arrangement.length === null ? null : formatLength(arrangement.length);
  return (
    <Panel>
      <PanelCells className="grid-cols-2 @3xl:grid-cols-4">
        <Metric
          label="Key"
          value={chartKey === null ? UNSET : keyContextLabel(chartKey)}
        />
        <Metric
          label="Tempo"
          value={
            arrangement.bpm === null || arrangement.bpm <= 0
              ? UNSET
              : `${arrangement.bpm} bpm`
          }
        />
        <Metric label="Meter" value={meter === "" ? UNSET : meter} />
        <Metric label="Length" value={length ?? UNSET} />
      </PanelCells>
    </Panel>
  );
};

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

const attachmentIcon: Record<SongAttachment["kind"], LucideIcon> = {
  pdf: FileText,
  image: Image,
  audio: AudioLines,
  video: Clapperboard,
  document: FileText,
  link: Link2,
  other: File,
};

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;

const fileSizeLabel = (bytes: number | null): string | null => {
  if (bytes === null || bytes <= 0) {
    return null;
  }
  if (bytes >= BYTES_PER_MB) {
    return `${(bytes / BYTES_PER_MB).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / BYTES_PER_KB))} KB`;
};

const attachmentName = (attachment: SongAttachment): string =>
  attachment.name || attachment.filename;

const AttachmentRowContent = ({
  attachment,
  note,
}: {
  attachment: SongAttachment;
  note: string | null;
}) => {
  const Icon =
    attachment.chart === undefined
      ? attachmentIcon[attachment.kind]
      : FileMusic;
  const detail = note ?? fileSizeLabel(attachment.fileSize);
  return (
    <>
      <ItemMedia variant="icon">
        <Icon className="text-muted-foreground" aria-hidden />
      </ItemMedia>
      <span className="min-w-0 flex-1 truncate">
        {attachmentName(attachment)}
      </span>
      {detail === null ? null : (
        <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
          {detail}
        </span>
      )}
    </>
  );
};

/**
 * A key's chord chart opens the chart page in that key; a link opens where it lives; a stored
 * PDF (Planning Center's lyrics sheet included) opens in the app's reader; any other stored file
 * opens from a fresh signed link.
 */
const AttachmentRow = ({
  songId,
  arrangementId,
  attachment,
  onOpen,
  onView,
}: {
  songId: string;
  arrangementId: string;
  attachment: SongAttachment;
  onOpen: (attachment: SongAttachment) => Promise<void>;
  onView: (attachment: SongAttachment) => void;
}) => {
  if (attachment.chart === "chord" && attachment.keyId !== null) {
    // Planning Center's chord chart for a key: the chart page shows it, in that key.
    return (
      <Item
        size="flush"
        render={
          <Link
            to="/songs/$songId/chart"
            params={{ songId }}
            search={{ arrangement: arrangementId, key: attachment.keyId }}
            aria-label={attachmentName(attachment)}
          />
        }
      >
        <AttachmentRowContent attachment={attachment} note="Chart" />
      </Item>
    );
  }
  if (attachment.kind === "link" && attachment.linkUrl !== null) {
    return (
      <Item
        size="flush"
        render={
          <a
            href={attachment.linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={attachmentName(attachment)}
          />
        }
      >
        <AttachmentRowContent attachment={attachment} note="Link" />
      </Item>
    );
  }
  if (!attachment.downloadable && !attachment.streamable) {
    // Licensed charts and the like: Planning Center shows them, this app can't.
    return (
      <Item
        size="flush"
        render={
          <a
            href={planningCenterArrangementUrl(songId, arrangementId)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${attachmentName(attachment)}, in Planning Center`}
          />
        }
      >
        <AttachmentRowContent
          attachment={attachment}
          note="In Planning Center"
        />
      </Item>
    );
  }
  return (
    <Item
      size="flush"
      render={<button type="button" aria-label={attachmentName(attachment)} />}
      onClick={() => {
        if (attachment.kind === "pdf" && attachment.downloadable) {
          onView(attachment);
          return;
        }
        void onOpen(attachment);
      }}
    >
      <AttachmentRowContent attachment={attachment} note={null} />
    </Item>
  );
};

/** Edge-to-edge rows under a quiet label, capped with "Show all N". */
const RowGroup = <Row,>({
  label,
  accessibleLabel,
  rows,
  previewRows,
  rowKey,
  renderRow,
}: {
  label: string;
  accessibleLabel: string;
  rows: readonly Row[];
  previewRows: number;
  rowKey: (row: Row) => string;
  renderRow: (row: Row) => ReactNode;
}) => {
  const [showAll, setShowAll] = useState(false);
  // "Show all" takes a row itself, so it only appears when it hides two or more.
  const capped = rows.length > previewRows + 1;
  const shown = capped && !showAll ? rows.slice(0, previewRows) : rows;
  return (
    <section aria-label={accessibleLabel} className="flex min-w-0 flex-col">
      <h3 className="text-muted-foreground px-3.5 pt-3 pb-1 text-xs tabular-nums">
        {label}
      </h3>
      <div className="flex min-w-0 flex-col items-start">
        <ul className="divide-border/60 flex w-full min-w-0 flex-col divide-y">
          {shown.map((row) => (
            <li key={rowKey(row)}>{renderRow(row)}</li>
          ))}
        </ul>
        {capped ? (
          <div className="border-border/60 w-full border-t px-1.5 py-1.5">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                setShowAll((current) => !current);
              }}
            >
              {showAll ? "Show less" : `Show all ${rows.length}`}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
};

const PlanningCenterLink = ({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
  >
    {children}
    <ExternalLink className="size-3" aria-hidden />
  </a>
);

/**
 * Files people uploaded to the arrangement and its keys, grouped as Planning Center groups
 * them: the arrangement's own (every key), then the chosen key's. Planning Center's own chord
 * chart and lyrics renders are listed too, as Planning Center lists them.
 */
const FilesCard = ({
  songId,
  arrangement,
  chartKey,
}: {
  songId: string;
  arrangement: ChordChartArrangement;
  chartKey: KeyOption | null;
}) => {
  const files = useSongAttachments(songId, arrangement.id);
  const openAttachment = useOpenSongAttachment(songId, arrangement.id);
  const [viewing, setViewing] = useState<SongAttachment | null>(null);
  let body: ReactNode = <RowsSkeleton label="Loading files" />;
  if (files.data === undefined) {
    if (files.isError) {
      body = (
        <SectionRetry
          message="Couldn’t load files."
          busy={files.isFetching}
          onRetry={() => {
            void files.refetch();
          }}
        />
      );
    }
  } else {
    const groups = songFileGroups(
      files.data.attachments,
      arrangement.keys,
      chartKey?.id ?? null
    );
    body =
      groups.length === 0 && !files.data.truncated ? (
        <p className="text-muted-foreground px-3.5 py-3 text-sm">
          No files ·{" "}
          <PlanningCenterLink
            href={planningCenterArrangementUrl(songId, arrangement.id)}
          >
            Add in Planning Center
          </PlanningCenterLink>
        </p>
      ) : (
        <div className="divide-border/60 flex flex-col divide-y">
          {groups.map((group) => (
            <RowGroup
              key={group.id}
              label={group.id === "arrangement" ? "Every key" : group.label}
              accessibleLabel={`${group.label} files`}
              rows={group.files}
              previewRows={FILE_PREVIEW_ROWS}
              rowKey={(attachment) => attachment.id}
              renderRow={(attachment) => (
                <AttachmentRow
                  songId={songId}
                  arrangementId={arrangement.id}
                  attachment={attachment}
                  onOpen={openAttachment}
                  onView={setViewing}
                />
              )}
            />
          ))}
          {files.data.truncated ? (
            <p className="text-muted-foreground px-3.5 py-2.5 text-xs">
              Some files aren&apos;t listed ·{" "}
              <PlanningCenterLink
                href={planningCenterArrangementUrl(songId, arrangement.id)}
              >
                Open in Planning Center
              </PlanningCenterLink>
            </p>
          ) : null}
        </div>
      );
  }
  return (
    <SectionCard label="Files" icon={Paperclip}>
      {body}
      <SongFileViewer
        songId={songId}
        arrangementId={arrangement.id}
        attachment={viewing}
        name={viewing === null ? "" : attachmentName(viewing)}
        onOpenOriginal={(attachment) => {
          void openAttachment(attachment);
        }}
        onClose={() => {
          setViewing(null);
        }}
      />
    </SectionCard>
  );
};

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
  if (history.data === undefined) {
    if (history.isError) {
      body = (
        <SectionRetry
          message="Couldn’t load history."
          busy={history.isFetching}
          onRetry={() => {
            void history.refetch();
          }}
        />
      );
    }
  } else {
    const { entries } = history.data;
    const { upcoming, past } = splitSongHistory(entries, now);
    const namesArrangement = historyNamesArrangements(entries);
    const lists = [
      { label: "Upcoming", rows: upcoming, previewRows: UPCOMING_PREVIEW_ROWS },
      { label: "Past year", rows: past, previewRows: PAST_PREVIEW_ROWS },
    ].filter((list) => list.rows.length > 0);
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
              label={`${list.label} · ${list.rows.length}`}
              accessibleLabel={list.label}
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
    <SectionCard label="Schedule" icon={CalendarDays} action={action}>
      {body}
    </SectionCard>
  );
};

/**
 * When the song was last and next sung and how often in the past year, laid out as a person's
 * Rotation is. It shares the Schedule's history read, whose card carries the Retry.
 */
const RotationCard = ({ songId, now }: { songId: string; now: Date }) => {
  const history = useSongHistory(songId);
  const timeZone = useOrganizationTimeZone();
  if (history.data === undefined && history.isError) {
    return null;
  }
  return (
    <SectionCard label="Rotation" icon={Clock3}>
      {history.data === undefined ? (
        <RowsSkeleton label="Loading rotation" />
      ) : (
        <dl className="divide-border/60 flex flex-col divide-y">
          {songFacts(
            history.data.entries,
            now,
            timeZone,
            history.data.truncated
          ).map((fact) => (
            <div
              key={fact.label}
              className="flex items-baseline justify-between gap-3 px-3.5 py-2.5"
            >
              <dt className="text-muted-foreground text-sm">{fact.label}</dt>
              <dd className="min-w-0 text-right text-sm tabular-nums">
                <span aria-hidden>{fact.value}</span>
                <span className="sr-only">{fact.accessibilityValue}</span>
                {fact.caption === null ? null : (
                  <span className="text-muted-foreground block truncate text-xs">
                    {fact.caption}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </SectionCard>
  );
};

/**
 * Everything under the title. The arrangement and key picked first scope what follows them
 * (the chart, the numbers, the files, the notes); when the song was sung and where sits beside.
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
  /** Starts a new arrangement; absent for people who can't create one. */
  onCreate: (() => void) | undefined;
  now: Date;
}) => {
  const { arrangement, key: chartKey } = selection;
  const rotation = <RotationCard songId={song.id} now={now} />;
  if (arrangement === null) {
    return (
      <SongPageLayout
        main={
          <>
            <NoArrangements songId={song.id} onCreate={onCreate} />
            <ScheduleCard songId={song.id} now={now} />
          </>
        }
        rail={rotation}
      />
    );
  }
  // Beside the pickers where they have room, and beside the chart on phones.
  const clickButton = (size: "sm" | "default") => (
    <ClickButton arrangement={arrangement} size={size} />
  );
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
        <div className="max-md:hidden">{clickButton("sm")}</div>
      </div>
      <div className="flex shrink-0 items-center gap-2 md:hidden">
        <ChartLink
          songId={song.id}
          arrangementId={arrangement.id}
          chartKey={chartKey}
          size="default"
          className="flex-1"
        />
        {clickButton("default")}
      </div>
      <SongPageLayout
        main={
          <>
            <ArrangementStats arrangement={arrangement} chartKey={chartKey} />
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
          <>
            {rotation}
            <SequenceCard sections={arrangement.sequence} />
            <NoteCards arrangement={arrangement} song={song} />
          </>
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
