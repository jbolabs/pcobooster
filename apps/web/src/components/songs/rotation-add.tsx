import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { DatedPlan } from "@pcobooster/planning-center-models/recent-sets";
import { Plus } from "@pcobooster/ui/icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Item } from "@/components/ui/item";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { servicesToAsk } from "@/hooks/use-add-song-to-plan";
import { addSongsToSet } from "@/hooks/use-add-songs-to-set";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import type { PlanService } from "@/hooks/use-plan-services";

const NO_SERVICES: readonly PlanService[] = [];

/** An empty day ahead: one press puts the song there, once it is known for which service. */
export const RotationAdd = ({
  song,
  plan,
  serviceTypeId,
  timeZone,
}: {
  song: { readonly id: string; readonly title: string };
  plan: DatedPlan;
  serviceTypeId: string;
  timeZone: string;
}) => {
  const queryClient = useQueryClient();
  const [services, setServices] = useState(NO_SERVICES);
  const day = formatCalendarDateLabel(
    plan.sortDate,
    timeZone,
    "weekdayMonthDay"
  );
  const close = () => {
    setServices(NO_SERVICES);
  };
  const add = (service: PlanService | null) => {
    addSongsToSet(
      queryClient,
      { serviceTypeId, planId: plan.id, timeId: service?.timeId ?? null },
      service === null ? day : `${day}, ${service.label}`,
      [
        {
          song: {
            ...song,
            author: "",
            themes: "",
            hidden: false,
            lastScheduledAt: null,
          },
          earlier: null,
          optimisticItemId: `optimistic-song-${song.id}-${crypto.randomUUID()}`,
        },
      ]
    );
    close();
  };
  // oxlint-disable-next-line react-doctor/query-mutation-missing-invalidation -- it only reads which services the plan holds
  const asking = useMutation({
    mutationFn: async () =>
      await servicesToAsk(
        queryClient,
        { serviceTypeId, planId: plan.id },
        timeZone
      ),
    onSuccess: (held) => {
      if (held.length === 0) {
        add(null);
        return;
      }
      setServices(held);
    },
  });
  const askOnce = useMutateOnce(asking);
  return (
    <ResponsivePopover
      open={services.length > 0}
      onOpenChange={(open) => {
        if (open) {
          askOnce();
          return;
        }
        close();
      }}
    >
      <div className="can-hover:opacity-0 can-hover:group-hover/row:opacity-100 can-hover:focus-within:opacity-100 can-hover:has-aria-expanded:opacity-100 -ml-2">
        <ResponsivePopoverTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Add ${song.title} to ${day}`}
            />
          }
        >
          <Plus className="text-muted-foreground" aria-hidden />
        </ResponsivePopoverTrigger>
      </div>
      <ResponsivePopoverContent align="start" className="w-56">
        <div className="md:px-3 md:pt-3">
          <ResponsivePopoverHeader>
            <ResponsivePopoverTitle>{day}</ResponsivePopoverTitle>
          </ResponsivePopoverHeader>
        </div>
        <div className="flex flex-col gap-0.5 p-1.5 max-md:px-2.25">
          {services.map((service) => (
            <Item
              key={service.timeId}
              size="row"
              render={<button type="button" aria-label={service.label} />}
              onClick={() => {
                add(service);
              }}
            >
              <span className="flex-1 text-left tabular-nums">
                {service.label}
              </span>
            </Item>
          ))}
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
