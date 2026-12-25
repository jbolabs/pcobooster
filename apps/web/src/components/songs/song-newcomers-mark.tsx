import type { SongNewcomers } from "@pcobooster/planning-center-models/song-newcomers";

import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { ReplayMask } from "@/lib/replay-mask";

/** "New to 4 of 11" beside a song; pressing it says who. */
export const SongNewcomersMark = ({
  title,
  newcomers: { people, total },
}: {
  title: string;
  newcomers: SongNewcomers;
}) => (
  <ResponsivePopover>
    <ResponsivePopoverTrigger
      render={
        <Button
          type="button"
          variant="link"
          size="xs"
          className="pointer-events-auto -mx-2.5 pointer-coarse:-mx-3"
          aria-label={`${title} is new to ${people.length} of ${total}`}
        />
      }
    >
      <span className="text-muted-foreground text-xs font-normal tabular-nums">
        New to {people.length} of {total}
      </span>
    </ResponsivePopoverTrigger>
    <ResponsivePopoverContent
      align="end"
      className="max-h-(--available-height) w-72 overflow-y-auto overscroll-contain"
    >
      <ResponsivePopoverHeader className="mx-4 mt-4 max-md:mx-0 max-md:mt-0">
        <ResponsivePopoverTitle>
          Not scheduled to play or sing it in a year
        </ResponsivePopoverTitle>
      </ResponsivePopoverHeader>
      <ul className="px-4 pt-2 pb-4 text-sm max-md:px-3">
        {people.map(({ personId, name, positions }) => (
          <li
            key={personId}
            className="flex min-h-8 items-center justify-between gap-4"
          >
            <ReplayMask className="min-w-0 truncate">{name}</ReplayMask>
            <span className="text-muted-foreground min-w-0 truncate">
              {positions.join(", ")}
            </span>
          </li>
        ))}
      </ul>
    </ResponsivePopoverContent>
  </ResponsivePopover>
);
