import { Plus } from "@pcobooster/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { PeopleSearchPicker } from "@/components/people-search-picker";
import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { givePosition } from "@/lib/give-position";
import type { PositionGift } from "@/lib/give-position";

/** Puts anyone on a position's list, so they can be scheduled in it. */
export const AddToPosition = ({
  position,
  memberIds,
}: {
  position: PositionGift["position"];
  memberIds: ReadonlySet<string>;
}) => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Add someone to ${position.positionName}`}
          />
        }
      >
        <Plus />
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title={`Add to ${position.positionName}`}
        align="end"
        className="w-[min(20rem,calc(100vw-2rem))]"
      >
        <PeopleSearchPicker
          icon={<Plus className="size-3.5 opacity-70" aria-hidden />}
          takenIds={memberIds}
          onChoose={(person) => {
            setOpen(false);
            void givePosition(queryClient, { person, position });
          }}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
