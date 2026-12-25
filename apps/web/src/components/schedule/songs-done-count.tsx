import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { songsDoneLabel } from "@pcobooster/planning-center-models/songs-done";
import type { SongDone } from "@pcobooster/planning-center-models/songs-done";
import { useEffect } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { SongsDone } from "@/hooks/use-songs-done";

/** The place of a person's count, which asks for it once it is on screen. */
export const SongsDoneSlot = ({
  personId,
  songsDone: { of, want },
  children,
}: {
  personId: string;
  songsDone: SongsDone;
  children: (songs: readonly SongDone[]) => ReactNode;
}) => {
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLSpanElement>();
  useEffect(() => {
    if (beenOnScreen) {
      want(personId);
    }
  }, [beenOnScreen, personId, want]);
  const songs = of(personId);
  return (
    <span ref={ref} className="shrink-0">
      {songs === null ? null : children(songs)}
    </span>
  );
};

/** "3 of 4 songs" for someone who could step in; pressing it says which. */
export const SongsDoneMark = ({ songs }: { songs: readonly SongDone[] }) => {
  const timeZone = useOrganizationTimeZone();
  return (
    <ResponsivePopover>
      <ResponsivePopoverTrigger
        render={
          <Button
            type="button"
            variant="link"
            size="xs"
            className="-mx-2.5 -my-2 pointer-coarse:-mx-3 pointer-coarse:-my-3"
          />
        }
      >
        <span className="text-muted-foreground text-xs font-normal tabular-nums">
          {songsDoneLabel(songs)}
        </span>
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        align="start"
        className="max-h-(--available-height) w-72 overflow-y-auto overscroll-contain"
      >
        <ResponsivePopoverHeader className="mx-4 mt-4 max-md:mx-0 max-md:mt-0">
          <ResponsivePopoverTitle>
            Last on a plan with each song
          </ResponsivePopoverTitle>
        </ResponsivePopoverHeader>
        <ul className="px-4 pt-2 pb-4 text-sm max-md:px-4">
          {songs.map(({ songId, title, last }) => (
            <li
              key={songId}
              className="flex min-h-8 items-center justify-between gap-4"
            >
              <span className="min-w-0 truncate">{title}</span>
              <span className="text-muted-foreground shrink-0">
                {last === null
                  ? "Not in a year"
                  : formatCalendarDateLabel(last, timeZone, "monthDay")}
              </span>
            </li>
          ))}
        </ul>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
