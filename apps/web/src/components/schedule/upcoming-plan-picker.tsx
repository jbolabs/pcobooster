import { formatNearbyDateLabel } from "@pcobooster/planning-center-models/calendar";
import { formatPlanDetail } from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { Item } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import type { PlanPick } from "@/hooks/use-add-song-to-plan";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { PlanService } from "@/hooks/use-plan-services";
import { useSongHistory } from "@/hooks/use-song-history";
import { useUpcomingPlans } from "@/hooks/use-upcoming-plans";
import { plansWithSong } from "@/lib/add-to-plan";

const SKELETON_ROWS = ["a", "b", "c", "d"];

const PlanRow = ({
  plan,
  now,
  namesServiceType,
  hasSong,
  adding,
  disabled,
  onPick,
}: {
  plan: ServicePlanRow;
  now: Date;
  namesServiceType: boolean;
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
  const service = [
    namesServiceType ? plan.serviceTypeName : null,
    formatPlanDetail(plan),
  ]
    .filter((part) => part !== null)
    .join(" · ");
  return (
    <Item
      size="row"
      render={
        <button
          type="button"
          disabled={disabled}
          aria-label={[
            date,
            ...(service === "" ? [] : [service]),
            ...(hasSong ? ["already on it"] : []),
          ].join(", ")}
        />
      }
      onClick={onPick}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium tabular-nums">{date}</span>
        {service === "" ? null : (
          <span className="text-muted-foreground truncate text-xs">
            {service}
          </span>
        )}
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

/** The plans coming up, to choose where a song goes, marking those it is on already. */
export const UpcomingPlanPicker = ({
  songId,
  serviceTypes,
  exceptPlanId = null,
  now,
  onPick,
}: {
  songId: string;
  serviceTypes: readonly ServiceType[];
  /** The plan the song is on now. */
  exceptPlanId?: string | null;
  now: Date;
  /** Answers with the plan's services when one has to be chosen first, or none once done. */
  onPick: (pick: PlanPick) => Promise<readonly PlanService[]>;
}) => {
  const {
    plans: upcoming,
    loading,
    failure,
  } = useUpcomingPlans(serviceTypes, { enabled: true, now });
  const plans = upcoming.filter(({ planId }) => planId !== exceptPlanId);
  const planned = plansWithSong(useSongHistory(songId).data);
  // oxlint-disable-next-line react-doctor/query-mutation-missing-invalidation -- whoever saves the choice updates the plan it changed
  const picking = useMutation({ mutationFn: onPick });
  const pickOnce = useMutateOnce(picking);
  const [asked, setAsked] = useState<{
    plan: ServicePlanRow;
    services: readonly PlanService[];
  } | null>(null);
  const pick = (plan: ServicePlanRow, timeId: string | null) => {
    pickOnce(
      { plan, timeId },
      {
        onSuccess: (services) => {
          if (services.length > 0) {
            setAsked({ plan, services });
          }
        },
      }
    );
  };

  return (
    <div className="max-h-80 overflow-y-auto overscroll-contain p-1.5 max-md:max-h-none max-md:px-2.25">
      {asked === null ? (
        <div className="flex flex-col gap-0.5">
          {plans.map((plan) => (
            <PlanRow
              now={now}
              key={plan.planId}
              plan={plan}
              namesServiceType={serviceTypes.length > 1}
              hasSong={planned.has(plan.planId)}
              adding={
                picking.isPending &&
                picking.variables.plan.planId === plan.planId
              }
              disabled={picking.isPending}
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
              <InlineRetry
                label="Couldn’t load every plan."
                failure={failure}
              />
            </div>
          )}
          {plans.length === 0 && !loading && failure === null ? (
            <p className="text-muted-foreground px-1.5 py-2 text-sm">
              No upcoming plans
            </p>
          ) : null}
        </div>
      ) : (
        <ServiceRows
          now={now}
          {...asked}
          addingTo={picking.isPending ? picking.variables.timeId : null}
          onPick={(timeId) => {
            pick(asked.plan, timeId);
          }}
        />
      )}
    </div>
  );
};
