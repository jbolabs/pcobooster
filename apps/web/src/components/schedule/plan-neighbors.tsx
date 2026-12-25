import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Pencil } from "lucide-react";
import { useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { PlanningCenterServicesIcon } from "@/components/planning-center-services-icon";
import {
  PlanTitlesEditor,
  usePlanTitlesEditor,
} from "@/components/schedule/plan-titles-editor";
import { Button } from "@/components/ui/button";
import { Item } from "@/components/ui/item";
import { MiddleTruncate } from "@/components/ui/middle-truncate";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePagePrefetch } from "@/hooks/use-page-prefetch";
import {
  ADJACENT_PLANS_LIMIT,
  createAdjacentPlansQueryOptions,
} from "@/hooks/use-plans";
import { readFailureOf } from "@/lib/load-failure";
import { buildPlanSubtitle, formatHeaderPlanDate } from "@/lib/plan-heading";
import { listedPlansOn, planTarget } from "@/lib/plan-neighbors";
import type { PlanDirection, PlanNeighbors } from "@/lib/plan-neighbors";

const planListSkeletonKeys = ["a", "b", "c", "d"];

const PlanRowText = ({
  date,
  subtitle,
}: {
  date: Date | string | undefined;
  subtitle: string | null;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  return (
    <span className="flex w-full min-w-0 flex-col items-start">
      <span className="text-sm font-medium tabular-nums">
        {formatHeaderPlanDate(date, orgTimeZone)}
      </span>
      {isNonEmptyString(subtitle) ? (
        <span className="text-muted-foreground w-full truncate text-xs">
          {subtitle}
        </span>
      ) : null}
    </span>
  );
};

/**
 * The plans on one side of the open plan. The loaded list covers the upcoming weeks; where
 * it runs out on that side, the rest are looked up once the list opens.
 */
export const PlanNeighborList = ({
  direction,
  neighbors,
  open,
  onOpenPlan,
  oldestFirst = false,
}: {
  direction: PlanDirection;
  neighbors: PlanNeighbors;
  /** False while the list animates out, when the next plan may already be open. */
  open: boolean;
  onOpenPlan: (plan: Plan) => void;
  /** Reads as a calendar does, for a list that runs through the open plan. */
  oldestFirst?: boolean;
}) => {
  const { getIntentProps } = usePagePrefetch();
  const listed = listedPlansOn(neighbors, direction);
  const needsLookup = listed.length < ADJACENT_PLANS_LIMIT;
  const lookup = useQuery({
    ...createAdjacentPlansQueryOptions(
      neighbors.serviceTypeId,
      neighbors.planId,
      direction
    ),
    enabled: needsLookup && open,
  });
  const nearestFirst = needsLookup ? (lookup.data ?? listed) : listed;
  const plans =
    oldestFirst && direction === "previous"
      ? nearestFirst.toReversed()
      : nearestFirst;
  const failure = readFailureOf([lookup]);
  const loadingCount =
    needsLookup && lookup.isPending ? ADJACENT_PLANS_LIMIT - listed.length : 0;
  const side = direction === "previous" ? "earlier" : "later";

  return (
    <div className="flex flex-col gap-0.5">
      {plans.map((plan) => {
        const subtitle = buildPlanSubtitle(
          neighbors.serviceTypeName,
          plan.title,
          plan.seriesTitle
        );
        return (
          <Item
            key={plan.id}
            size="row"
            render={
              <Link
                to="/services/$serviceTypeId/plans/$planId/$view"
                params={{
                  serviceTypeId: neighbors.serviceTypeId,
                  planId: plan.id,
                  view: neighbors.view,
                }}
                search={neighbors.slot}
                {...getIntentProps(planTarget(neighbors.serviceTypeId, plan))}
                onClick={() => {
                  onOpenPlan(plan);
                }}
              />
            }
          >
            <PlanRowText date={plan.sortDate} subtitle={subtitle} />
          </Item>
        );
      })}
      {planListSkeletonKeys.slice(0, loadingCount).map((key) => (
        <div
          key={key}
          className="flex min-h-10 flex-col justify-center gap-1.5 px-1.5"
        >
          <Skeleton variant="text" className="h-3.5 w-32" />
          <Skeleton variant="text" className="h-3 w-24" />
        </div>
      ))}
      {failure === null ? null : (
        <div className="px-1.5 py-2">
          <InlineRetry
            label={`Couldn’t load ${side} plans.`}
            failure={failure}
          />
        </div>
      )}
      {plans.length === 0 && loadingCount === 0 && failure === null ? (
        <p className="text-muted-foreground px-1.5 py-2 text-sm">
          No {side} plans
        </p>
      ) : null}
    </div>
  );
};

/**
 * A phone's plan title: opens the plans around this one, on the same view, and the way to
 * Planning Center, so the title keeps the room. Wider screens have these beside the title.
 */
export const PlanSwitcher = ({
  neighbors,
  plan: openPlan,
  subtitle,
  canEditTitle,
  onOpenPlan,
}: {
  neighbors: PlanNeighbors;
  plan: Plan;
  subtitle: string | null;
  canEditTitle: boolean;
  onOpenPlan: (direction: PlanDirection, plan: Plan) => void;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const planDate = formatHeaderPlanDate(openPlan.sortDate, orgTimeZone);
  // Too narrow for both titles; the list below shows the series too.
  const heading =
    buildPlanSubtitle(neighbors.serviceTypeName, openPlan.title) ?? subtitle;
  const [open, setOpen] = useState(false);
  const editor = usePlanTitlesEditor(neighbors.serviceTypeId, openPlan);
  const list = (direction: PlanDirection) => (
    <PlanNeighborList
      direction={direction}
      neighbors={neighbors}
      open={open}
      oldestFirst
      onOpenPlan={(plan) => {
        setOpen(false);
        onOpenPlan(direction, plan);
      }}
    />
  );
  return (
    <>
      <ResponsivePopover open={open} onOpenChange={setOpen}>
        <ResponsivePopoverTrigger
          render={
            <Item
              size="row"
              render={
                <button
                  type="button"
                  aria-label={`${heading ?? neighbors.serviceTypeName}, ${planDate}`}
                />
              }
            />
          }
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="min-w-0 text-base leading-tight font-semibold tracking-tight">
              <MiddleTruncate text={heading ?? neighbors.serviceTypeName} />
            </span>
            <span className="text-muted-foreground truncate text-xs tabular-nums">
              {planDate}
              {heading === null ? null : ` · ${neighbors.serviceTypeName}`}
            </span>
          </span>
          <ChevronDown
            className="text-muted-foreground size-4 shrink-0 max-[22.5rem]:hidden"
            aria-hidden
          />
        </ResponsivePopoverTrigger>
        <ResponsivePopoverContent title={neighbors.serviceTypeName} showTitle>
          <div className="flex flex-col gap-0.5 p-1.5">
            {list("previous")}
            <div className="relative">
              <Item size="row" aria-current="page" variant="selected">
                <span
                  className={canEditTitle ? "min-w-0 flex-1 pr-10" : "w-full"}
                >
                  <PlanRowText date={openPlan.sortDate} subtitle={subtitle} />
                </span>
              </Item>
              {canEditTitle ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Edit title"
                  className="absolute inset-y-0 right-1 my-auto"
                  onClick={() => {
                    setOpen(false);
                    editor.handleOpenChange(true);
                  }}
                >
                  <Pencil className="size-4" />
                </Button>
              ) : null}
            </div>
            {list("next")}
          </div>
          {isNonEmptyString(openPlan.planningCenterUrl) ? (
            <div className="border-border/60 border-t p-1.5">
              <Item
                size="row"
                render={
                  <a
                    href={openPlan.planningCenterUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Open in Planning Center"
                    onClick={() => {
                      setOpen(false);
                    }}
                  />
                }
              >
                <PlanningCenterServicesIcon className="size-4 shrink-0" />
                Open in Planning Center
              </Item>
            </div>
          ) : null}
        </ResponsivePopoverContent>
      </ResponsivePopover>
      <PlanTitlesEditor editor={editor} />
    </>
  );
};
