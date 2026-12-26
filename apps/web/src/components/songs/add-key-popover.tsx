import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import { addableKeys } from "@pcobooster/planning-center-models/song-detail";
import type { KeyOption } from "@pcobooster/planning-center-models/types";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
} from "@/components/ui/responsive-popover";
import { useAddArrangementKey } from "@/hooks/use-chord-chart-song";
import { useOpenedFromMenu } from "@/hooks/use-opened-from-menu";
import type { OpenedFromMenu } from "@/hooks/use-opened-from-menu";

/** Adds a key to the arrangement and shows it. */
export const AddKeyPopover = ({
  songId,
  arrangement,
  onAdded,
  opener,
  anchor,
}: OpenedFromMenu & {
  songId: string;
  arrangement: ChordChartArrangement;
  onAdded: (key: KeyOption) => void;
}) => {
  const [open, setOpen] = useState(false);
  useOpenedFromMenu(opener, setOpen);
  const { mutate, isPending } = useAddArrangementKey(songId, arrangement.id);
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverContent
        title="Add key"
        showTitle
        anchor={anchor}
        finalFocus={anchor}
        align="end"
        className="w-64"
      >
        <div className="flex flex-col gap-3 p-2 max-md:px-3 max-md:pb-4">
          {addableKeys(arrangement.keys).map((group) => (
            <div key={group.keys[0].name} className="grid grid-cols-4 gap-1">
              {group.keys.map(({ name, taken }) => (
                <Button
                  key={name}
                  variant="ghost"
                  disabled={taken || isPending}
                  onClick={() => {
                    setOpen(false);
                    mutate(name, { onSuccess: onAdded });
                  }}
                >
                  {name}
                </Button>
              ))}
            </div>
          ))}
          {arrangement.keys.length === 0 ? (
            <p className="text-muted-foreground px-1 text-xs">
              Plans with this arrangement get this key
            </p>
          ) : null}
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
