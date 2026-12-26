import type { RepeatedItem } from "@pcobooster/planning-center-models/repeat-plan-item";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { CalendarSync } from "lucide-react";
import { useState } from "react";

import { LaterPlansForm } from "@/components/schedule/later-plans-form";
import { Button } from "@/components/ui/button";
import { HoverLabel } from "@/components/ui/hover-card";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
} from "@/components/ui/responsive-dialog";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import { usePlansAfter } from "@/hooks/use-plans-after";
import type { DatedPlan } from "@/hooks/use-plans-after";
import {
  useRepeatPlanItem,
  useRepeatedItems,
} from "@/hooks/use-repeat-plan-item";
import type { RepeatSource } from "@/hooks/use-repeat-plan-item";

const effectOf = (repeated: RepeatedItem, count: number): string => {
  if (repeated.kind === "same") {
    return "Already there";
  }
  const place =
    repeated.after === null
      ? "First"
      : `After ${repeated.after.title || "an untitled item"}`;
  return repeated.rows.length === count
    ? place
    : `${place}, ${count - repeated.rows.length} already there`;
};

const RepeatItemForm = ({
  source,
  planId,
  later,
  serviceTypeId,
  onClose,
}: {
  source: RepeatSource;
  planId: string;
  later: readonly DatedPlan[];
  serviceTypeId: string;
  onClose: () => void;
}) => {
  const { items, along, plans, loading, failure } = useRepeatedItems(
    source,
    planId,
    later,
    serviceTypeId
  );
  const title = source.item.title || "Untitled item";
  const [chosenIds, setChosenIds] = useState<ReadonlySet<string>>(new Set());
  const repeat = useRepeatPlanItem(serviceTypeId);
  const repeatOnce = useMutateOnce(repeat);
  return (
    <LaterPlansForm
      source={
        along === 0
          ? title
          : `${title} and ${along} ${along === 1 ? "row" : "rows"}`
      }
      verb="Add"
      rows={plans.map(({ plan, repeated }) => ({
        plan,
        effect: repeated === null ? null : effectOf(repeated, along + 1),
        checked: repeated?.kind === "same" || chosenIds.has(plan.id),
        canChoose: repeated?.kind === "add",
      }))}
      loading={loading}
      failure={failure}
      saving={repeat.isPending}
      onChoose={(id, checked) => {
        setChosenIds(
          new Set(
            checked
              ? [...chosenIds, id]
              : [...chosenIds].filter((chosen) => chosen !== id)
          )
        );
      }}
      onSave={() => {
        repeatOnce(
          {
            source,
            items,
            plans: plans.flatMap(({ plan, repeated }) =>
              repeated?.kind === "add" && chosenIds.has(plan.id) ? [plan] : []
            ),
          },
          { onSuccess: onClose }
        );
      }}
    />
  );
};

/** Puts a header or item, such as an announcement, or the selected rows on the plans that follow. */
export const RepeatItem = ({
  item,
  rowIds,
  serviceTypeId,
  planId,
  isSection = false,
  shownIn,
}: {
  item: PlanItem;
  /** Every selected row, `item` being the first; without them the item goes alone. */
  rowIds?: readonly string[];
  serviceTypeId: string | null;
  planId: string | null;
  /** A header with rows under it, which go along. */
  isSection?: boolean;
  /** An icon in the details, or a named button in a phone's sheet or the selection's bar. */
  shownIn: "pane" | "sheet" | "bar";
}) => {
  const [open, setOpen] = useState(false);
  const { later } = usePlansAfter(serviceTypeId, planId);
  if (
    (item.song !== null && rowIds === undefined) ||
    serviceTypeId === null ||
    planId === null ||
    later.length === 0
  ) {
    return null;
  }
  const label = isSection ? "Use section on other plans" : "Use on other plans";
  const handleOpen = () => {
    setOpen(true);
  };
  return (
    <>
      {shownIn === "pane" ? (
        <HoverLabel
          label={label}
          trigger={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={label}
              onClick={handleOpen}
            />
          }
        >
          <CalendarSync />
        </HoverLabel>
      ) : (
        <Button
          type="button"
          {...(shownIn === "sheet"
            ? { variant: "outline", className: "h-11 w-full" }
            : { variant: "ghost", size: "sm" })}
          onClick={handleOpen}
        >
          <CalendarSync />
          <span
            className={shownIn === "bar" ? "@max-[32rem]:sr-only" : undefined}
          >
            {label}
          </span>
        </Button>
      )}
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent desktopClassName="sm:max-w-md">
          {open ? (
            <RepeatItemForm
              source={{ item, rowIds }}
              planId={planId}
              later={later}
              serviceTypeId={serviceTypeId}
              onClose={() => {
                setOpen(false);
              }}
            />
          ) : null}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
};
