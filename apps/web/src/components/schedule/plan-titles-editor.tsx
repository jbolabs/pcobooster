import {
  PLAN_TITLE_MAX_LENGTH,
  SERIES_TITLE_MAX_LENGTH,
} from "@pcobooster/contracts/http/catalog";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  planTitlesEdit,
  planTitlesOf,
  plansJoiningSeries,
} from "@pcobooster/planning-center-models/plan-titles";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
} from "@/components/ui/responsive-popover";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePersistOnClosePopover } from "@/hooks/use-persist-on-close-popover";
import { usePlansAfter } from "@/hooks/use-plans-after";
import {
  useSeriesOnPlans,
  useUpdatePlanTitles,
} from "@/hooks/use-update-plan-titles";

/** A plan's title and series as they are typed, saved as the editor closes. */
export const usePlanTitlesEditor = (serviceTypeId: string, plan: Plan) => {
  const saved = planTitlesOf(plan);
  const [draft, setDraft] = useState(saved);
  /** The last plan of the series, or empty for this plan alone. */
  const [throughId, setThroughId] = useState("");
  const { later } = usePlansAfter(serviceTypeId, plan.id);
  const { mutate } = useUpdatePlanTitles(serviceTypeId, plan);
  const { mutate: addSeries } = useSeriesOnPlans(serviceTypeId);
  const { open, handleOpenChange, contentRef } = usePersistOnClosePopover({
    onOpen: () => {
      setDraft(saved);
      setThroughId("");
    },
    onClose: () => {
      const edit = planTitlesEdit(saved, draft);
      if (edit !== null) {
        mutate(edit);
      }
      const seriesTitle = draft.seriesTitle.trim();
      const plans =
        seriesTitle === ""
          ? []
          : plansJoiningSeries(later, throughId, seriesTitle);
      if (plans.length > 0) {
        addSeries({ seriesTitle, plans });
      }
    },
    enterToClose: true,
  });
  return {
    draft,
    setDraft,
    throughId,
    setThroughId,
    later,
    open,
    handleOpenChange,
    contentRef,
  };
};

export const PlanTitlesEditor = ({
  editor: {
    draft,
    setDraft,
    throughId,
    setThroughId,
    later,
    open,
    handleOpenChange,
    contentRef,
  },
  children,
}: {
  editor: ReturnType<typeof usePlanTitlesEditor>;
  /** The trigger, unless something else opens the editor. */
  children?: ReactNode;
}) => {
  const id = useId();
  const timeZone = useOrganizationTimeZone();
  return (
    <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
      {children}
      <ResponsivePopoverContent
        ref={contentRef}
        title="Plan title"
        align="start"
        className="w-80"
      >
        <div className="flex flex-col gap-3 p-4 max-md:px-3 max-md:pt-0 max-md:pb-3">
          <Field>
            <FieldLabel htmlFor={`${id}-title`}>Title</FieldLabel>
            <Input
              id={`${id}-title`}
              autoComplete="off"
              enterKeyHint="done"
              maxLength={PLAN_TITLE_MAX_LENGTH}
              value={draft.title}
              onChange={(event) => {
                setDraft({ ...draft, title: event.target.value });
              }}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-series`}>Series</FieldLabel>
            <Input
              id={`${id}-series`}
              autoComplete="off"
              enterKeyHint="done"
              maxLength={SERIES_TITLE_MAX_LENGTH}
              value={draft.seriesTitle}
              onChange={(event) => {
                setDraft({ ...draft, seriesTitle: event.target.value });
              }}
            />
          </Field>
          {later.length === 0 ? null : (
            <Field>
              <FieldLabel htmlFor={`${id}-through`}>
                Series runs through
              </FieldLabel>
              <NativeSelect
                id={`${id}-through`}
                className="w-full"
                disabled={draft.seriesTitle.trim() === ""}
                value={throughId}
                onChange={(event) => {
                  setThroughId(event.target.value);
                }}
              >
                <NativeSelectOption value="">This plan</NativeSelectOption>
                {later.map((plan) => {
                  const day = formatCalendarDateLabel(
                    plan.sortDate,
                    timeZone,
                    "weekdayMonthDay"
                  );
                  const { seriesTitle } = planTitlesOf(plan);
                  return (
                    <NativeSelectOption key={plan.id} value={plan.id}>
                      {seriesTitle === "" ? day : `${day} · ${seriesTitle}`}
                    </NativeSelectOption>
                  );
                })}
              </NativeSelect>
            </Field>
          )}
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
