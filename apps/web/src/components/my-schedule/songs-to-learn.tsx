import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  songAgainNote,
  wasPlayedBefore,
} from "@pcobooster/planning-center-models/songs-to-learn";
import type {
  ScheduledPlan,
  SongToLearn,
} from "@pcobooster/planning-center-models/songs-to-learn";
import { useQuery } from "@tanstack/react-query";
import { Music } from "lucide-react";
import { useState } from "react";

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
import { createSongHistoryQueryOptions } from "@/hooks/use-song-history";
import { useSongsToLearn } from "@/hooks/use-songs-to-learn";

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
  const detail = [
    history === undefined ||
    wasPlayedBefore(history.entries, todayKey, orgTimeZone)
      ? null
      : "Not sung in the past year",
    songAgainNote(song, (date) =>
      formatCalendarDateLabel(date, orgTimeZone, "monthDay")
    ),
  ]
    .filter((part) => part !== null)
    .join(" · ");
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
        {detail === "" ? null : (
          <span className="text-muted-foreground block">{detail}</span>
        )}
      </span>
      <span className="shrink-0 font-medium tabular-nums">
        {keys.join(", ")}
      </span>
    </li>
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
  const { days, loading, failure } = useSongsToLearn(entries, orgTimeZone);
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
          {listed.map(({ dayKey, date, songs }) => (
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
