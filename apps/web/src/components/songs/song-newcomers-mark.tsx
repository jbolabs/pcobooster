import { newToEverySongLabel } from "@pcobooster/planning-center-models/song-newcomers";
import type {
  Musician,
  SongNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";

import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { ReplayMask } from "@/lib/replay-mask";

/** A few words that name people when pressed. They arrive after their row, so they take only a line’s height. */
const WhoMark = ({
  label,
  describedAs,
  title,
  people,
}: {
  label: string;
  /** What a screen reader says, where the words alone don't say which song. */
  describedAs?: string;
  title: string;
  people: readonly Musician[];
}) => (
  <ResponsivePopover>
    <ResponsivePopoverTrigger
      render={
        <Button
          type="button"
          variant="link"
          size="xs"
          className="pointer-events-auto -mx-2.5 -my-1 pointer-coarse:-mx-3 pointer-coarse:-my-2"
          aria-label={describedAs}
        />
      }
    >
      <span className="text-muted-foreground text-xs font-normal tabular-nums">
        {label}
      </span>
    </ResponsivePopoverTrigger>
    <ResponsivePopoverContent
      align="end"
      className="max-h-(--available-height) w-72 overflow-y-auto overscroll-contain"
    >
      <ResponsivePopoverHeader className="mx-4 mt-4 max-md:mx-0 max-md:mt-0">
        <ResponsivePopoverTitle>{title}</ResponsivePopoverTitle>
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

/** "New to 4 of 11" beside a song; pressing it says who. */
export const SongNewcomersMark = ({
  title,
  newcomers: { people, total },
}: {
  title: string;
  newcomers: SongNewcomers;
}) => (
  <WhoMark
    label={`New to ${people.length} of ${total}`}
    describedAs={`${title} is new to ${people.length} of ${total}`}
    title="Not scheduled to play or sing it in a year"
    people={people}
  />
);

/** "1 person is new to every song", once for the whole plan; pressing it says who. */
export const NewToEverySongMark = ({
  people,
}: {
  people: readonly Musician[];
}) =>
  people.length === 0 ? null : (
    <WhoMark
      label={newToEverySongLabel(people.length)}
      title="Not scheduled to play or sing any of their songs in a year"
      people={people}
    />
  );
