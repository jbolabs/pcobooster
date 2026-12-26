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

const effectOf = (repeated: RepeatedItem): string => {
  if (repeated.kind === "same") {
    return "Already there";
  }
  return repeated.after === null
    ? "First"
    : `After ${repeated.after.title || "an untitled item"}`;
};

const RepeatItemForm = ({
  item,
  planId,
  later,
  serviceTypeId,
  onClose,
}: {
  item: PlanItem;
  planId: string;
  later: readonly DatedPlan[];
  serviceTypeId: string;
  onClose: () => void;
}) => {
  const { items, along, plans, loading, failure } = useRepeatedItems(
    item,
    planId,
    later,
    serviceTypeId
  );
  const [chosenIds, setChosenIds] = useState<ReadonlySet<string>>(new Set());
  const repeat = useRepeatPlanItem(serviceTypeId);
  const repeatOnce = useMutateOnce(repeat);
  return (
    <LaterPlansForm
      source={
        along === 0
          ? item.title || "Untitled item"
          : `${item.title || "Untitled section"} and ${along} ${along === 1 ? "row" : "rows"}`
      }
      verb="Add"
      rows={plans.map(({ plan, repeated }) => ({
        plan,
        effect: repeated === null ? null : effectOf(repeated),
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
            item,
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

/** Puts a header or item, such as an announcement, on the plans that follow. */
export const RepeatItem = ({
  item,
  serviceTypeId,
  planId,
  isSection,
  inSheet,
}: {
  item: PlanItem;
  serviceTypeId: string | null;
  planId: string | null;
  /** A header with rows under it, which go along. */
  isSection: boolean;
  /** On a phone, a full-width button among the sheet's actions. */
  inSheet: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const { later } = usePlansAfter(serviceTypeId, planId);
  if (
    item.song !== null ||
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
      {inSheet ? (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full"
          onClick={handleOpen}
        >
          <CalendarSync />
          {label}
        </Button>
      ) : (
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
      )}
      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent desktopClassName="sm:max-w-md">
          {open ? (
            <RepeatItemForm
              item={item}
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
