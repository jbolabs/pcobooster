import { CalendarPlus, UserPlus } from "@pcobooster/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { PeopleSearchPicker } from "@/components/people-search-picker";
import { Item } from "@/components/ui/item";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import type { PeopleSearchResult } from "@/hooks/use-people-search";
import { offerPosition } from "@/lib/give-position";
import { ReplayMask } from "@/lib/replay-mask";
import { addWithUndo } from "@/lib/schedule/add-with-undo";
import type { AssignPersonInput } from "@/lib/schedule/plan-person-writes";

type SomeoneElseSlot = AssignPersonInput["slot"] & {
  readonly teamName: string;
  readonly positionName: string;
};

interface SomeoneElseRowProps {
  /** A name nobody on the position has, which the search opens with. */
  missingName: string;
  /** Null until a position is picked. */
  slot: SomeoneElseSlot | null;
  /** Who is in the position already; null when that isn’t known, or it has no list. */
  memberIds: ReadonlySet<string> | null;
}

export const SomeoneElseRow = ({
  missingName,
  slot,
  memberIds,
}: SomeoneElseRowProps) => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const handleChoose = (person: PeopleSearchResult) => {
    if (slot === null) {
      return;
    }
    setOpen(false);
    const schedule = async () => {
      const added = await addWithUndo(
        queryClient,
        { slot, person, oneOff: true },
        false
      );
      if (added && memberIds !== null && !memberIds.has(person.id)) {
        offerPosition(queryClient, { person, position: slot });
      }
    };
    void schedule();
  };

  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        render={
          <Item
            size="sm"
            render={
              <button
                type="button"
                aria-label={
                  missingName === "" ? "Schedule someone else" : undefined
                }
              />
            }
          />
        }
      >
        <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full">
          <UserPlus className="size-4" aria-hidden />
        </span>
        <span className="text-foreground min-w-0 flex-1 truncate text-sm font-medium">
          {missingName === "" ? (
            "Someone else…"
          ) : (
            <>
              Search everyone for “<ReplayMask>{missingName}</ReplayMask>”
            </>
          )}
        </span>
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title="Schedule someone else"
        align="start"
        side="bottom"
        sideOffset={8}
        className="w-[min(24rem,calc(100vw-2rem))]"
      >
        <PeopleSearchPicker
          initialQuery={missingName}
          icon={<CalendarPlus className="size-3.5 opacity-70" aria-hidden />}
          onChoose={slot === null ? null : handleChoose}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
