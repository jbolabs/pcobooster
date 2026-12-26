import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import type { ServiceLength } from "@pcobooster/planning-center-models/service-parts";
import { setListText } from "@pcobooster/planning-center-models/set-list-text";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { HoverLabel } from "@/components/ui/hover-card";
import { useCopyText } from "@/hooks/use-copy-text";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";

/** Copies the plan's songs and keys as a message for the band. */
export const CopySetListButton = ({
  lengths,
  planDate,
}: {
  /** The plan's services, with what each holds. */
  lengths: readonly ServiceLength[];
  planDate: Date | null;
}) => {
  const timeZone = useOrganizationTimeZone();
  const { copied, copy } = useCopyText("Your browser blocked copying.");
  const text = setListText(
    planDate === null
      ? null
      : formatCalendarDateLabel(planDate, timeZone, "weekdayMonthDay"),
    lengths.map(({ time, items }) => ({
      time: time === null ? null : formatTimeOfDay(time.startsAt, timeZone),
      items,
    }))
  );
  if (text === "") {
    return null;
  }
  const label = copied ? "Copied" : "Copy set list";
  return (
    <HoverLabel
      label={label}
      trigger={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          onClick={() => {
            void copy(text);
          }}
        />
      }
    >
      {copied ? <Check /> : <Copy />}
    </HoverLabel>
  );
};
