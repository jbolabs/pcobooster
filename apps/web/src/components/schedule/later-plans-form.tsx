import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { ReactNode } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { DatedPlan } from "@/hooks/use-plans-after";
import type { LoadFailure } from "@/lib/load-failure";
import { cn } from "@/lib/utils";

export interface LaterPlanRow {
  readonly plan: DatedPlan;
  /** What saving would do there; null until it is known. */
  readonly effect: string | null;
  /** Whether the effect is worth a second look before saving. */
  readonly isWarning?: boolean;
  readonly checked: boolean;
  /** Whether there is anything to save there. */
  readonly canChoose: boolean;
}

const saveLabel = (verb: "Add" | "Save", plans: number): string => {
  if (plans === 0) {
    return verb;
  }
  return plans === 1 ? `${verb} to 1 plan` : `${verb} to ${plans} plans`;
};

/** Other plans, to choose which of them get what `source` names. */
export const LaterPlansForm = ({
  title = "Use on other plans",
  source,
  children,
  rows,
  verb = "Save",
  save,
  loading,
  failure,
  saving,
  onChoose,
  onSave,
}: {
  title?: string;
  source: ReactNode;
  /** A choice to make before the plans. */
  children?: ReactNode;
  rows: readonly LaterPlanRow[];
  verb?: "Add" | "Save";
  /** The button, when ticked plans aren’t what it counts. */
  save?: { readonly label: string; readonly canSave: boolean };
  loading: boolean;
  failure: LoadFailure | null;
  saving: boolean;
  onChoose: (planId: string, checked: boolean) => void;
  onSave: () => void;
}) => {
  const timeZone = useOrganizationTimeZone();
  const chosen = rows.filter(({ checked, canChoose }) => checked && canChoose);
  const { label, canSave } = save ?? {
    label: saveLabel(verb, chosen.length),
    canSave: chosen.length > 0,
  };
  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave) {
          onSave();
        }
      }}
    >
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>{title}</ResponsiveDialogTitle>
        <ResponsiveDialogDescription>{source}</ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      {children}
      <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain max-md:px-4">
        {failure === null ? null : (
          <InlineRetry label="Couldn’t load every plan." failure={failure} />
        )}
        <ul className="flex flex-col" aria-busy={loading}>
          {rows.map(
            ({
              plan: { id, sortDate },
              effect,
              isWarning = false,
              checked,
              canChoose,
            }) => (
              <li key={id}>
                <Label className="min-h-11">
                  <Checkbox
                    className="mx-1"
                    checked={checked}
                    disabled={saving || !canChoose}
                    onCheckedChange={(next) => {
                      onChoose(id, next);
                    }}
                  />
                  <span className="flex-1 leading-normal whitespace-nowrap tabular-nums">
                    {formatCalendarDateLabel(
                      sortDate,
                      timeZone,
                      "weekdayMonthDay"
                    )}
                  </span>
                  {effect === null ? (
                    loading && (
                      <Skeleton variant="text" className="h-3.5 w-28" />
                    )
                  ) : (
                    <span
                      className={cn(
                        "line-clamp-1 text-right leading-normal font-normal tabular-nums",
                        isWarning
                          ? "text-status-scheduled"
                          : "text-muted-foreground"
                      )}
                    >
                      {effect}
                    </span>
                  )}
                </Label>
              </li>
            )
          )}
        </ul>
      </div>
      <ResponsiveDialogFooter>
        <Button type="submit" disabled={!canSave || saving}>
          {saving ? <Spinner /> : null}
          {label}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
};
