import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import type { ServiceLength } from "@pcobooster/planning-center-models/service-parts";
import { setListText } from "@pcobooster/planning-center-models/set-list-text";
import { Check, Copy } from "@pcobooster/ui/icons";

import { Button } from "@/components/ui/button";
import { HoverLabel } from "@/components/ui/hover-card";
import { useCopyText } from "@/hooks/use-copy-text";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";

interface SetListCopy {
  /** The plan's services, with what each holds. */
  lengths: readonly Pick<ServiceLength, "time" | "items">[];
  planDate: Date | null;
}

/** The plan's songs and keys as a message for the band; `copy` is null without any songs. */
export const useCopySetList = ({ lengths, planDate }: SetListCopy) => {
  const timeZone = useOrganizationTimeZone();
  const { copied, copy } = useCopyText("Your browser blocked copying.");
  const date =
    planDate === null
      ? null
      : formatCalendarDateLabel(planDate, timeZone, "weekdayMonthDay");
  const text = setListText(
    date,
    lengths.map(({ time, items }) => ({
      time: time === null ? null : formatTimeOfDay(time.startsAt, timeZone),
      items,
    }))
  );
  return {
    copied,
    date,
    copy:
      text === ""
        ? null
        : () => {
            void copy(text);
          },
  };
};

/** Copies a set from a list of them. */
export const CopySetListButton = ({
  className,
  ...set
}: SetListCopy & { className?: string }) => {
  const { copied, date, copy } = useCopySetList(set);
  if (copy === null) {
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
          className={className}
          aria-label={date === null ? label : `${label}, ${date}`}
          onClick={copy}
        />
      }
    >
      {copied ? <Check /> : <Copy />}
    </HoverLabel>
  );
};
