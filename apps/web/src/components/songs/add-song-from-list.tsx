import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { Plus } from "@pcobooster/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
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
import { servicesToAsk } from "@/hooks/use-add-song-to-plan";
import type { PlanPick } from "@/hooks/use-add-song-to-plan";
import { addSongsToSet } from "@/hooks/use-add-songs-to-set";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { PlanService } from "@/hooks/use-plan-services";

/** Puts a listed song on an upcoming plan, in the key it was last used in, without leaving the list. */
export const AddSongFromList = ({
  song,
  serviceTypes,
  now,
}: {
  song: {
    readonly id: string;
    readonly title: string;
    readonly author: string;
  };
  /** Those whose plans the person can edit. */
  serviceTypes: readonly ServiceType[];
  now: Date;
}) => {
  const queryClient = useQueryClient();
  const timeZone = useOrganizationTimeZone();
  const [open, setOpen] = useState(false);
  const handlePick = async ({
    plan,
    timeId,
  }: PlanPick): Promise<readonly PlanService[]> => {
    const services = await servicesToAsk(queryClient, plan, timeZone);
    if (timeId === null && services.length > 0) {
      return services;
    }
    setOpen(false);
    addSongsToSet(
      queryClient,
      { serviceTypeId: plan.serviceTypeId, planId: plan.planId, timeId },
      [
        serviceTypes.length > 1 ? plan.serviceTypeName : null,
        formatCalendarDateLabel(plan.sortDate, timeZone, "weekdayMonthDay"),
        services.find((service) => service.timeId === timeId)?.label,
      ]
        .flatMap((part) => part ?? [])
        .join(", "),
      [
        {
          song: { ...song, themes: "", hidden: false, lastScheduledAt: null },
          earlier: null,
          optimisticItemId: `optimistic-song-${song.id}-${crypto.randomUUID()}`,
        },
      ]
    );
    return [];
  };
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Add ${song.title} to a plan`}
          />
        }
      >
        <Plus aria-hidden />
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent align="end" className="w-80">
        <div className="md:px-3 md:pt-3">
          <ResponsivePopoverHeader>
            <ResponsivePopoverTitle>Add “{song.title}”</ResponsivePopoverTitle>
          </ResponsivePopoverHeader>
        </div>
        <UpcomingPlanPicker
          songId={song.id}
          serviceTypes={serviceTypes}
          now={now}
          onPick={handlePick}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
