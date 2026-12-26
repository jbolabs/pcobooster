import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { Check, Copy } from "lucide-react";

import { PaperTeamItems } from "@/components/schedule/paper-team-items";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCopyText } from "@/hooks/use-copy-text";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { buildWeeksPaper } from "@/lib/schedule/weeks-paper";
import { weeksText } from "@/lib/schedule/weeks-text";

/** Copies who serves where on this plan as a message, for every team or one. */
export const CopyLineupButton = ({
  groups,
  planDate,
}: {
  groups: readonly TeamPositionGroup[] | undefined;
  planDate: Date | null;
}) => {
  const timeZone = useOrganizationTimeZone();
  const { copied, copy } = useCopyText("Your browser blocked copying.");
  const teams = buildWeeksPaper("positions", [groups ?? []]);
  if (planDate === null || teams.length === 0) {
    return null;
  }
  const date = formatCalendarDateLabel(planDate, timeZone, "weekdayMonthDay");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="ghost" />}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span aria-live="polite" className="max-md:sr-only">
          {copied ? "Copied" : "Copy"}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <PaperTeamItems
          teams={teams}
          onChoose={(chosen) => {
            void copy(weeksText("positions", chosen, [date]));
          }}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
