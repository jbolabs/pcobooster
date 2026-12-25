import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { songChangeNote } from "@pcobooster/planning-center-models/seen-songs";
import {
  hasLaterChange,
  songAgainNote,
  wasPlayedBefore,
} from "@pcobooster/planning-center-models/songs-to-learn";
import type {
  ScheduledPlan,
  SongToLearn,
  SongsToLearnDay,
} from "@pcobooster/planning-center-models/songs-to-learn";
import { useQuery } from "@tanstack/react-query";
import { Music } from "lucide-react";
import { Fragment, useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { ScheduleRowsSkeleton } from "@/components/my-schedule/my-schedule-skeletons";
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
import { useRememberListedSongs } from "@/hooks/use-seen-songs";
import type { PlanSongs } from "@/hooks/use-seen-songs";
import { createSongHistoryQueryOptions } from "@/hooks/use-song-history";
import { useSongsToLearn } from "@/hooks/use-songs-to-learn";
import { cn } from "@/lib/utils";

/** Two services' songs are enough to practice; the rest stay a press away, and unread. */
const COLLAPSED_DAYS = 2;

const SongRow = ({
  song,
  todayKey,
  orgTimeZone,
}: {
  song: SongToLearn;
  todayKey: string;
  orgTimeZone: string;
}) => {
  const { songId, arrangementId, keyId, title, keys } = song;
  // Someone may not be allowed to read a song's history; the row then says nothing about it.
  const { data: history } = useQuery({
    ...createSongHistoryQueryOptions(songId),
    enabled: songId !== null,
  });
  const notes = [
    { text: songChangeNote(song.seen), changed: true },
    {
      text:
        history === undefined ||
        wasPlayedBefore(history.entries, todayKey, orgTimeZone)
          ? null
          : "Not sung in the past year",
      changed: false,
    },
    {
      text: songAgainNote(song, (date) =>
        formatCalendarDateLabel(date, orgTimeZone, "monthDay")
      ),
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

/** The days in view; what they list counts as seen once it has been on screen. */
const SongDays = ({
  days,
  plans,
  todayKey,
  orgTimeZone,
}: {
  days: readonly SongsToLearnDay[];
  plans: readonly PlanSongs[];
  todayKey: string;
  orgTimeZone: string;
}) => {
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLDivElement>();
  useRememberListedSongs(days, plans, beenOnScreen);
  return (
    <div ref={ref} className="divide-border/60 flex flex-col divide-y">
      {days.map(({ dayKey, date, songs }) => (
        <section
          key={dayKey}
          className="flex items-start gap-4 px-3.5 py-2 text-sm"
        >
          <h3 className="w-14 shrink-0 py-1.5 font-medium tabular-nums pointer-coarse:py-2.5">
            {formatCalendarDateLabel(date, orgTimeZone, "monthDay")}
          </h3>
          <ul className="min-w-0 flex-1">
            {songs.map((song) => (
              <SongRow
                key={song.songId ?? song.title}
                song={song}
                todayKey={todayKey}
                orgTimeZone={orgTimeZone}
              />
            ))}
          </ul>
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
