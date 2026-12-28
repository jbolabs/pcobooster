import type {
  ChordChartArrangement,
  ChordChartSong,
} from "@pcobooster/contracts/http/chord-charts";
import { keyContextLabel } from "@pcobooster/planning-center-models/song-detail";
import type {
  KeyOption,
  ServiceType,
} from "@pcobooster/planning-center-models/types";
import { Plus } from "@pcobooster/ui/icons";
import { useState } from "react";

import { UpcomingPlanPicker } from "@/components/schedule/upcoming-plan-picker";
import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { useAddSongToPlan } from "@/hooks/use-add-song-to-plan";
import { useEditableServiceTypes } from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";

const NO_SERVICE_TYPES: ServiceType[] = [];
interface SongChoice {
  song: ChordChartSong;
  arrangement: ChordChartArrangement;
  chartKey: KeyOption | null;
}

/**
 * Puts the song on an upcoming plan in the arrangement and key the page shows. Only for people
 * who can edit a service type's plans.
 */
export const AddToPlanButton = ({
  now,
  ...choice
}: SongChoice & { now: Date }) => {
  const { data: serviceTypes } = useServiceTypes();
  const editable = useEditableServiceTypes(serviceTypes ?? NO_SERVICE_TYPES);
  const [open, setOpen] = useState(false);
  const add = useAddSongToPlan(choice);
  if (editable.length === 0) {
    return null;
  }
  const { chartKey } = choice;
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        render={<Button type="button" variant="ghost" size="sm" />}
      >
        <Plus aria-hidden data-icon="inline-start" />
        Add to plan
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent align="end" className="w-80">
        <div className="md:px-3 md:pt-3">
          <ResponsivePopoverHeader>
            <ResponsivePopoverTitle>
              {chartKey === null
                ? "Add to plan"
                : `Add to plan in ${keyContextLabel(chartKey)}`}
            </ResponsivePopoverTitle>
          </ResponsivePopoverHeader>
        </div>
        <UpcomingPlanPicker
          songId={choice.song.id}
          serviceTypes={editable}
          now={now}
          onPick={async (pick) => {
            const result = await add.mutateAsync(pick);
            if (result.kind === "ask") {
              return result.services;
            }
            setOpen(false);
            return [];
          }}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
