import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { Check, Copy, Ellipsis, History } from "@pcobooster/ui/icons";
import { useState } from "react";

import { EarlierTeamDialog } from "@/components/schedule/earlier-team-dialog";
import { PaperTeamItems } from "@/components/schedule/paper-team-items";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCopyText } from "@/hooks/use-copy-text";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { isUpcoming } from "@/lib/schedule/upcoming";
import { buildWeeksPaper } from "@/lib/schedule/weeks-paper";
import { weeksText } from "@/lib/schedule/weeks-text";

/** What people do with a lineup now and then, kept out of the way of filling it. */
export const LineupMoreMenu = ({
  groups,
  serviceTypeId,
  planId,
  dateKey,
}: {
  groups: readonly TeamPositionGroup[] | undefined;
  serviceTypeId: string;
  planId: string;
  /** The plan's sort instant as an ISO string. */
  dateKey: string | null;
}) => {
  const timeZone = useOrganizationTimeZone();
  const { schedule: canSchedule } = usePlanControls(serviceTypeId);
  const { copied, copy } = useCopyText("Your browser blocked copying.");
  const [groupsBefore, setGroupsBefore] = useState<
    readonly TeamPositionGroup[] | null
  >(null);
  if (dateKey === null || groups === undefined) {
    return null;
  }
  const canBringBack = canSchedule && isUpcoming(dateKey);
  const teams = buildWeeksPaper("positions", [groups]);
  if (!canBringBack && teams.length === 0) {
    return null;
  }
  const date = formatCalendarDateLabel(
    new Date(dateKey),
    timeZone,
    "weekdayMonthDay"
  );
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="More"
            />
          }
        >
          {copied ? <Check aria-hidden /> : <Ellipsis aria-hidden />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44">
          {canBringBack ? (
            <DropdownMenuItem
              onSelect={() => {
                setGroupsBefore(groups);
              }}
            >
              <History aria-hidden />
              Earlier team
            </DropdownMenuItem>
          ) : null}
          {teams.length === 0 ? null : (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Copy aria-hidden />
                Copy as text
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-52">
                <PaperTeamItems
                  teams={teams}
                  onChoose={(chosen) => {
                    void copy(weeksText("positions", chosen, [date]));
                  }}
                />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <span aria-live="polite" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
      <EarlierTeamDialog
        groups={groupsBefore}
        plan={{ serviceTypeId, planId, dateKey }}
        onClose={() => {
          setGroupsBefore(null);
        }}
      />
    </>
  );
};
