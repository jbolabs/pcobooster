import type {
  ChordChartArrangement,
  ChordChartSong,
} from "@pcobooster/contracts/http/chord-charts";
import { formatNearbyDateLabel } from "@pcobooster/planning-center-models/calendar";
import { formatPlanDetail } from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import { keyContextLabel } from "@pcobooster/planning-center-models/song-detail";
import type {
  KeyOption,
  ServiceType,
} from "@pcobooster/planning-center-models/types";
import { Plus } from "lucide-react";
import { useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { Button } from "@/components/ui/button";
import { Item } from "@/components/ui/item";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useAddSongToPlan } from "@/hooks/use-add-song-to-plan";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { PlanService } from "@/hooks/use-plan-services";
import { useEditableServiceTypes } from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
import { useSongHistory } from "@/hooks/use-song-history";
import { useUpcomingPlans } from "@/hooks/use-upcoming-plans";
import { plansWithSong } from "@/lib/add-to-plan";

const NO_SERVICE_TYPES: ServiceType[] = [];
const SKELETON_ROWS = ["a", "b", "c", "d"];

interface SongChoice {
  song: ChordChartSong;
  arrangement: ChordChartArrangement;
  chartKey: KeyOption | null;
}

const PlanRow = ({
  plan,
  now,
  hasSong,
  adding,
  disabled,
  onPick,
}: {
  plan: ServicePlanRow;
  now: Date;
  hasSong: boolean;
  adding: boolean;
  disabled: boolean;
  onPick: () => void;
}) => {
  const timeZone = useOrganizationTimeZone();
  const date = formatNearbyDateLabel(
    plan.sortDate,
    now,
    timeZone,
    "weekdayMonthDay",
    "weekdayMonthDayYear"
  );
  const detail = formatPlanDetail(plan);
  const service =
    detail === undefined || detail === null
      ? plan.serviceTypeName
      : `${plan.serviceTypeName} · ${detail}`;
  return (
    <Item
      size="row"
      render={
        <button
          type="button"
          disabled={disabled}
          aria-label={[
            date,
            service,
            ...(hasSong ? ["already on it"] : []),
          ].join(", ")}
        />
      }
      onClick={onPick}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium tabular-nums">{date}</span>
        <span className="text-muted-foreground truncate text-xs">
          {service}
        </span>
      </span>
      {hasSong ? (
        <span className="text-muted-foreground shrink-0 text-xs">
          Already on it
        </span>
      ) : null}
      {adding ? <Spinner /> : null}
    </Item>
  );
};

/** The services one plan holds, to choose which the song is for. */
const ServiceRows = ({
  plan,
  now,
  services,
  addingTo,
  onPick,
}: {
  plan: ServicePlanRow;
  now: Date;
  services: readonly PlanService[];
  /** The service the song is being added to. */
  addingTo: string | null;
  onPick: (timeId: string) => void;
}) => {
  const timeZone = useOrganizationTimeZone();
  return (
    <div className="flex flex-col gap-0.5">
      <h3 className="px-1.5 py-1 text-sm font-medium tabular-nums">
        {formatNearbyDateLabel(
          plan.sortDate,
          now,
          timeZone,
          "weekdayMonthDay",
          "weekdayMonthDayYear"
        )}
      </h3>
      {services.map(({ timeId, label }) => (
        <Item
          key={timeId}
          size="row"
          render={
            <button
              type="button"
              disabled={addingTo !== null}
              aria-label={label}
            />
          }
          onClick={() => {
            onPick(timeId);
          }}
        >
          <span className="flex-1 text-left tabular-nums">{label}</span>
          {addingTo === timeId ? <Spinner /> : null}
        </Item>
      ))}
    </div>
  );
};

const PlanChoices = ({
  choice,
  serviceTypes,
  open,
  now,
  onAdded,
}: {
  choice: SongChoice;
  serviceTypes: readonly ServiceType[];
  open: boolean;
  now: Date;
  onAdded: () => void;
}) => {
  const { plans, loading, failure } = useUpcomingPlans(serviceTypes, {
    enabled: open,
    now,
  });
  const planned = plansWithSong(useSongHistory(choice.song.id).data);
  const add = useAddSongToPlan(choice);
  const addOnce = useMutateOnce(add);
  const [asked, setAsked] = useState<{
    plan: ServicePlanRow;
    services: readonly PlanService[];
  } | null>(null);
  const pick = (plan: ServicePlanRow, timeId: string | null) => {
    addOnce(
      { plan, timeId },
      {
        onSuccess: (result) => {
          if (result.kind === "ask") {
            setAsked({ plan, services: result.services });
          } else {
            onAdded();
          }
        },
      }
    );
  };

  if (asked !== null) {
    return (
      <ServiceRows
        now={now}
        {...asked}
        addingTo={add.isPending ? add.variables.timeId : null}
        onPick={(timeId) => {
          pick(asked.plan, timeId);
        }}
      />
    );
  }
  return (
    <div className="flex flex-col gap-0.5">
      {plans.map((plan) => (
        <PlanRow
          now={now}
          key={plan.planId}
          plan={plan}
          hasSong={planned.has(plan.planId)}
          adding={add.isPending && add.variables.plan.planId === plan.planId}
          disabled={add.isPending}
          onPick={() => {
            pick(plan, null);
          }}
        />
      ))}
      {loading && plans.length === 0
        ? SKELETON_ROWS.map((row) => (
            <div
              key={row}
              className="flex min-h-10 flex-col justify-center gap-1.5 px-1.5"
            >
              <Skeleton variant="text" className="h-3.5 w-32" />
              <Skeleton variant="text" className="h-3 w-24" />
            </div>
          ))
        : null}
      {failure === null ? null : (
        <div className="px-1.5 py-2">
          <InlineRetry label="Couldn’t load every plan." failure={failure} />
        </div>
      )}
      {plans.length === 0 && !loading && failure === null ? (
        <p className="text-muted-foreground px-1.5 py-2 text-sm">
          No upcoming plans
        </p>
      ) : null}
    </div>
  );
};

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
        <div className="max-h-80 overflow-y-auto overscroll-contain p-1.5 max-md:max-h-none max-md:px-2.25">
          <PlanChoices
            choice={choice}
            serviceTypes={editable}
            open={open}
            now={now}
            onAdded={() => {
              setOpen(false);
            }}
          />
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
