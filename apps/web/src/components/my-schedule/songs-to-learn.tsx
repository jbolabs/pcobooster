import type { SongHistory } from "@pcobooster/contracts/http/songs";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { songChangeNote } from "@pcobooster/planning-center-models/seen-songs";
import {
  hasLaterChange,
  pastSongNote,
  songAgainNote,
} from "@pcobooster/planning-center-models/songs-to-learn";
import type {
  OwnPlan,
  ScheduledPlan,
  SongToLearn,
  SongsToLearnDay,
} from "@pcobooster/planning-center-models/songs-to-learn";
import { useQueries } from "@tanstack/react-query";
import { Music } from "lucide-react";
import { Fragment, useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { ScheduleRowsSkeleton } from "@/components/my-schedule/my-schedule-skeletons";
import { RemovedSongs } from "@/components/songs/removed-songs";
import { SongLink } from "@/components/songs/song-link";
import { Button } from "@/components/ui/button";
import {
  Panel,
  PanelBody,
  PanelHeading,
  PanelRows,
  PanelSection,
} from "@/components/ui/panel";
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import { useMyPastYear } from "@/hooks/use-my-past-year";
import { useRememberListedSongs } from "@/hooks/use-seen-songs";
import type { PlanSongs } from "@/hooks/use-seen-songs";
import { createSongHistoryQueryOptions } from "@/hooks/use-song-history";
import { useSongsToLearn } from "@/hooks/use-songs-to-learn";
import { cn } from "@/lib/utils";

/** Two services' songs are enough to practice; the rest stay a press away, and unread. */
const COLLAPSED_DAYS = 2;

/** The person's own plans, once their whole past year is read. */
interface OwnPlans {
  readonly plans: readonly OwnPlan[];
  readonly aheadPlanIds: ReadonlySet<string>;
}

const SongRow = ({
  song,
  history,
  own,
  todayKey,
  orgTimeZone,
}: {
  song: SongToLearn;
  /** Undefined until it is known, or when the person may not read it. */
  history: SongHistory | undefined;
  own: OwnPlans | null;
  todayKey: string;
  orgTimeZone: string;
}) => {
  const { songId, arrangementId, keyId, title, keys } = song;
  const formatDay = (day: Date) =>
    formatCalendarDateLabel(day, orgTimeZone, "monthDay");
  const notes = [
    { text: song.isBackup ? "Backup" : null, changed: false },
    { text: songChangeNote(song.seen), changed: true },
    {
      text: pastSongNote(song, history, own, todayKey, orgTimeZone, formatDay),
      changed: false,
    },
    {
      text: songAgainNote(song, formatDay),
      changed: hasLaterChange(song),
    },
  ].filter(({ text }) => text !== null);
  return (
    <li className="hover:bg-muted active:bg-muted relative -mx-2 flex items-start justify-between gap-4 rounded-md px-2 py-1.5 pointer-coarse:py-2.5">
      <span className="min-w-0">
        <span className="block font-medium">
          {songId === null ? (
            title
          ) : (
            <SongLink
              songId={songId}
              arrangementId={arrangementId}
              keyId={keyId}
              wholeRow
            >
              {title}
            </SongLink>
          )}
        </span>
        {notes.length === 0 ? null : (
          <span className="text-muted-foreground block">
            {notes.map(({ text, changed }, index) => (
              <Fragment key={text}>
                {index === 0 ? null : " · "}
                <span className={cn(changed && "text-status-scheduled")}>
                  {text}
                </span>
              </Fragment>
            ))}
          </span>
        )}
      </span>
      <span className="shrink-0 font-medium tabular-nums">
        {keys.join(", ")}
      </span>
    </li>
  );
};

/**
 * A day's songs. What the past year says about them arrives late and adds lines, so it waits until
 * all of it is in and the rows move once, not one after the other.
 */
const SongRows = ({
  songs,
  own,
  isReadingOwn,
  todayKey,
  orgTimeZone,
}: {
  songs: readonly SongToLearn[];
  own: OwnPlans | null;
  /** Their past year is still to come. */
  isReadingOwn: boolean;
  todayKey: string;
  orgTimeZone: string;
}) => {
  // Someone may not be allowed to read a song's history; its row then says nothing about it.
  const histories = useQueries({
    queries: songs.map(({ songId }) => ({
      ...createSongHistoryQueryOptions(songId),
      enabled: songId !== null,
    })),
  });
  const isPastKnown =
    !isReadingOwn && histories.every(({ isLoading }) => !isLoading);
  return (
    <ul>
      {songs.map((song, index) => (
        <SongRow
          key={song.songId ?? song.title}
          song={song}
          history={isPastKnown ? histories[index]?.data : undefined}
          own={own}
          todayKey={todayKey}
          orgTimeZone={orgTimeZone}
        />
      ))}
    </ul>
  );
};

/** The days in view; what they list counts as seen once it has been on screen. */
const SongDays = ({
  days,
  plans,
  aheadPlanIds,
  todayKey,
  orgTimeZone,
}: {
  days: readonly SongsToLearnDay[];
  plans: readonly PlanSongs[];
  aheadPlanIds: ReadonlySet<string>;
  todayKey: string;
  orgTimeZone: string;
}) => {
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLDivElement>();
  useRememberListedSongs(days, plans, beenOnScreen);
  // Someone's own past isn't worth a request until their songs are in view.
  const { data: ownPlans, isError } = useMyPastYear(beenOnScreen);
  const own = ownPlans === undefined ? null : { plans: ownPlans, aheadPlanIds };
  return (
    <div ref={ref} className="divide-border/60 flex flex-col divide-y">
      {days.map(({ dayKey, date, songs, removed }) => (
        <section
          key={dayKey}
          className="flex items-start gap-4 px-3.5 py-2 text-sm"
        >
          <h3 className="w-14 shrink-0 py-1.5 font-medium tabular-nums pointer-coarse:py-2.5">
            {formatCalendarDateLabel(date, orgTimeZone, "monthDay")}
          </h3>
          <div className="min-w-0 flex-1">
            <SongRows
              songs={songs}
              own={own}
              isReadingOwn={own === null && !isError}
              todayKey={todayKey}
              orgTimeZone={orgTimeZone}
            />
            <RemovedSongs
              songs={removed}
              className="py-1.5 text-sm pointer-coarse:py-2.5"
            />
          </div>
        </section>
      ))}
    </div>
  );
};

/** What to practice for the next few services. Absent when their plans have no songs. */
export const SongsToLearn = ({
  entries,
  todayKey,
  orgTimeZone,
}: {
  entries: readonly ScheduledPlan[];
  todayKey: string;
  orgTimeZone: string;
}) => {
  const { days, plans, loading, failure } = useSongsToLearn(
    entries,
    orgTimeZone
  );
  const [expanded, setExpanded] = useState(false);
  if (!loading && failure === null && days.length === 0) {
    return null;
  }
  const listed = expanded ? days : days.slice(0, COLLAPSED_DAYS);
  const total = days.reduce((count, { songs }) => count + songs.length, 0);
  return (
    <Panel aria-busy={loading}>
      <PanelHeading
        icon={<Music />}
        title="Songs to learn"
        summary={total === 0 ? undefined : total}
      />
      {loading ? (
        <ScheduleRowsSkeleton rows={COLLAPSED_DAYS} />
      ) : (
        <PanelBody>
          <SongDays
            days={listed}
            plans={plans}
            aheadPlanIds={new Set(entries.map(({ planId }) => planId))}
            todayKey={todayKey}
            orgTimeZone={orgTimeZone}
          />
          {failure === null ? null : (
            <PanelSection>
              <InlineRetry
                label="Couldn’t load every song."
                failure={failure}
              />
            </PanelSection>
          )}
          {listed.length < days.length ? (
            <PanelRows>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setExpanded(true);
                }}
              >
                Show all {total} songs
              </Button>
            </PanelRows>
          ) : null}
        </PanelBody>
      )}
    </Panel>
  );
};
