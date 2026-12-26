import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";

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

export interface LaterPlanRow {
  readonly plan: DatedPlan;
  /** What saving would do there; null until it is known. */
  readonly effect: string | null;
  readonly checked: boolean;
  /** Whether there is anything to save there. */
  readonly canChoose: boolean;
}

const saveLabel = (verb: string, plans: number): string => {
  if (plans === 0) {
    return verb;
  }
  return plans === 1 ? `${verb} to 1 plan` : `${verb} to ${plans} plans`;
};

/** The plans that follow this one, to choose which of them get what `source` names. */
export const LaterPlansForm = ({
  source,
  rows,
  verb,
  loading,
  failure,
  saving,
  onChoose,
  onSave,
}: {
  source: string;
  rows: readonly LaterPlanRow[];
  verb: "Add" | "Save";
  loading: boolean;
  failure: LoadFailure | null;
  saving: boolean;
  onChoose: (planId: string, checked: boolean) => void;
  onSave: () => void;
}) => {
  const timeZone = useOrganizationTimeZone();
  const chosen = rows.filter(({ checked, canChoose }) => checked && canChoose);
  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (chosen.length > 0) {
          onSave();
        }
      }}
    >
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>Use on other plans</ResponsiveDialogTitle>
        <ResponsiveDialogDescription>{source}</ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain max-md:px-4">
        {failure === null ? null : (
          <InlineRetry label="Couldn’t load every plan." failure={failure} />
        )}
        <ul className="flex flex-col" aria-busy={loading}>
          {rows.map(
            ({ plan: { id, sortDate }, effect, checked, canChoose }) => (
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
                    <span className="text-muted-foreground line-clamp-1 text-right leading-normal font-normal tabular-nums">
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
        <Button type="submit" disabled={chosen.length === 0 || saving}>
          {saving ? <Spinner /> : null}
          {saveLabel(verb, chosen.length)}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
};
