import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import { addableKeys } from "@pcobooster/planning-center-models/song-detail";
import type { KeyOption } from "@pcobooster/planning-center-models/types";
import { Plus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { useAddArrangementKey } from "@/hooks/use-chord-chart-song";

/** Adds a key to the arrangement and shows it. */
export const AddKeyButton = ({
  songId,
  arrangement,
  onAdded,
}: {
  songId: string;
  arrangement: ChordChartArrangement;
  onAdded: (key: KeyOption) => void;
}) => {
  const [open, setOpen] = useState(false);
  const { mutate, isPending } = useAddArrangementKey(songId, arrangement.id);
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        render={<Button variant="ghost" disabled={isPending} />}
      >
        <Plus aria-hidden />
        Key
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title="Add key"
        showTitle
        align="start"
        className="w-64"
      >
        <div className="flex flex-col gap-3 p-2 max-md:px-3 max-md:pb-4">
          {addableKeys(arrangement.keys).map((group) => (
            <div key={group.keys[0].name} className="grid grid-cols-4 gap-1">
              {group.keys.map(({ name, taken }) => (
                <Button
                  key={name}
                  variant="ghost"
                  disabled={taken}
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
