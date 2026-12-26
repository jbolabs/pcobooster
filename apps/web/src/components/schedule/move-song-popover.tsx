import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";

import { UpcomingPlanPicker } from "@/components/schedule/upcoming-plan-picker";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
} from "@/components/ui/responsive-popover";
import { servicesToAsk } from "@/hooks/use-add-song-to-plan";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { currentDate } from "@/lib/clock";
import type { SongMove } from "@/lib/plan-history";

/** Chooses another day of the same service for a song on a plan. */
export const MoveSongPopover = ({
  songId,
  serviceType,
  planId,
  trigger,
  onMove,
}: {
  songId: string;
  serviceType: ServiceType;
  planId: string;
  /** The button that opens it, a `ResponsivePopoverTrigger`. */
  trigger: ReactNode;
  onMove: (to: SongMove) => void;
}) => {
  const queryClient = useQueryClient();
  const timeZone = useOrganizationTimeZone();
  const [open, setOpen] = useState(false);
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      {trigger}
      <ResponsivePopoverContent align="end" className="w-72">
        <div className="md:px-3 md:pt-3">
          <ResponsivePopoverHeader>
            <ResponsivePopoverTitle>Move to another day</ResponsivePopoverTitle>
          </ResponsivePopoverHeader>
        </div>
        <UpcomingPlanPicker
          songId={songId}
          serviceTypes={[serviceType]}
          exceptPlanId={planId}
          now={currentDate()}
          onPick={async ({ plan, timeId }) => {
            if (timeId === null) {
              const services = await servicesToAsk(queryClient, plan, timeZone);
              if (services.length > 0) {
                return services;
              }
            }
            setOpen(false);
            onMove({
              serviceTypeId: plan.serviceTypeId,
              planId: plan.planId,
              timeId,
              dateLabel: formatCalendarDateLabel(
                plan.sortDate,
                timeZone,
                "monthDay"
              ),
            });
            return [];
          }}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
