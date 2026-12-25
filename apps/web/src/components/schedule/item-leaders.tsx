import type { ItemLeader } from "@pcobooster/planning-center-models/item-leaders";

import { ReplayMask } from "@/lib/replay-mask";
import { cn } from "@/lib/utils";

/** What follows the name of a leader who won't be leading as things stand. */
const statusText: Record<ItemLeader["status"], string> = {
  scheduled: "",
  declined: "declined",
  open: "open",
  away: "Leader not on this plan",
};

/** The names of who leads an item, saying so when one of them isn't there to lead it. */
export const ItemLeaders = ({
  leaders,
  labeled = false,
  className,
}: {
  leaders: readonly ItemLeader[];
  /** Beside the word "Leader", which then needn't be said again. */
  labeled?: boolean;
  className?: string;
}) =>
  leaders.length === 0 ? null : (
    <span className={cn("min-w-0", className)}>
      {leaders.map(({ name, status }, index) => (
        <span key={`${status}:${name}`}>
          {index === 0 ? "" : ", "}
          {name === null ? null : <ReplayMask>{name}</ReplayMask>}
          {status === "scheduled" ? null : (
            <span className="text-status-declined">
              {name === null ? "" : " "}
              {labeled && status === "away"
                ? "Not on this plan"
                : statusText[status]}
            </span>
          )}
        </span>
      ))}
    </span>
  );
