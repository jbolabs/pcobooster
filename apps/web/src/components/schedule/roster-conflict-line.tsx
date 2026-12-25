import { rosterConflictLabel } from "@pcobooster/planning-center-models/roster-conflicts";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";

/** Under a scheduled person's name: why they may not make it. */
export const RosterConflictLine = ({
  conflict,
}: {
  conflict: RosterConflict | undefined;
}) => {
  const label = conflict === undefined ? null : rosterConflictLabel(conflict);
  return label === null ? null : (
    <span className="text-status-scheduled truncate text-xs">
      <span className="sr-only">, </span>
      {label}
    </span>
  );
};
