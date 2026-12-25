import {
  PLAN_TITLE_MAX_LENGTH,
  SERIES_TITLE_MAX_LENGTH,
} from "@pcobooster/contracts/http/catalog";
import {
  planTitlesEdit,
  planTitlesOf,
} from "@pcobooster/planning-center-models/plan-titles";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
} from "@/components/ui/responsive-popover";
import { usePersistOnClosePopover } from "@/hooks/use-persist-on-close-popover";
import { useUpdatePlanTitles } from "@/hooks/use-update-plan-titles";

/** A plan's title and series as they are typed, saved as the editor closes. */
export const usePlanTitlesEditor = (serviceTypeId: string, plan: Plan) => {
  const saved = planTitlesOf(plan);
  const [draft, setDraft] = useState(saved);
  const { mutate } = useUpdatePlanTitles(serviceTypeId, plan);
  const { open, handleOpenChange, contentRef } = usePersistOnClosePopover({
    onOpen: () => {
      setDraft(saved);
    },
    onClose: () => {
      const edit = planTitlesEdit(saved, draft);
      if (edit !== null) {
        mutate(edit);
      }
    },
    enterToClose: true,
  });
  return { draft, setDraft, open, handleOpenChange, contentRef };
};

export const PlanTitlesEditor = ({
  editor: { draft, setDraft, open, handleOpenChange, contentRef },
  children,
}: {
  editor: ReturnType<typeof usePlanTitlesEditor>;
  /** The trigger, unless something else opens the editor. */
  children?: ReactNode;
}) => {
  const id = useId();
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
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
