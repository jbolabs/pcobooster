import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type { SlotRef } from "@pcobooster/planning-center-models/scheduling-notifications";
import type {
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import type { ReactNode } from "react";

import { PageScrollArea } from "@/components/page-shell";
import { TeamRoster } from "@/components/schedule/team-roster";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";

interface LineupTabProps {
  /** Shown above the teams, such as the button that suggests a lineup. */
  action?: ReactNode;
  groups: TeamPositionGroup[];
  isLoading: boolean;
  serviceTypeId: string | null;
  planId: string | null;
  seriesId: string | null;
  /** The plan's sort instant as an ISO string. */
  dateKey: string | null;
  planTimes: PlanTime[];
  conflicts: ReadonlyMap<string, RosterConflict>;
  collapsedTeams: Record<string, boolean>;
  onToggleTeam: (teamId: string) => void;
  onSelectPosition: (slot: SlotRef) => void;
  getSlotIntentProps?: GetIntentPrefetchProps<SlotRef>;
  onAddPosition?: (
    team: { teamId: string; teamName: string },
    positionName: string
  ) => SlotRef | null;
}

/** Every team's roster at once, side by side in one row that scrolls sideways. */
export const LineupTab = ({ action, ...props }: LineupTabProps) => (
  <PageScrollArea axis="both">
    <div className="flex flex-col gap-3">
      {action}
      <TeamRoster layout="row" personAction="edit" {...props} />
    </div>
  </PageScrollArea>
);
