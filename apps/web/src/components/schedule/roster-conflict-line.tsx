import { rosterConflictLabel } from "@pcobooster/planning-center-models/roster-conflicts";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";

import { cn } from "@/lib/utils";

/** Under a scheduled person's name: why they may not make it. */
export const RosterConflictLine = ({
  conflict,
  wraps = false,
}: {
  conflict: RosterConflict | undefined;
  /** Shows the whole reason, on as many lines as it takes. */
  wraps?: boolean;
}) => {
  const label = conflict === undefined ? null : rosterConflictLabel(conflict);
  return label === null ? null : (
    <span
      className={cn(
        "text-status-scheduled text-xs",
        !wraps && "min-[19rem]:truncate"
      )}
    >
      <span className="sr-only">, </span>
      {label}
    </span>
  );
};
