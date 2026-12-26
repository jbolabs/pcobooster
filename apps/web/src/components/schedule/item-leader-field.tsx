import { UnfoldMoreIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  itemLeaders,
  leaderChoices,
} from "@pcobooster/planning-center-models/item-leaders";
import type { LeaderChoice } from "@pcobooster/planning-center-models/item-leaders";
import type {
  PlanItem,
  PlanItemLeader,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

import { ItemLeaders } from "@/components/schedule/item-leaders";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { ReplayMask } from "@/lib/replay-mask";

const ChoiceRow = ({
  choice: { leader, name, status, position, leads },
  onSet,
}: {
  choice: LeaderChoice;
  onSet: (leader: PlanItemLeader, leads: boolean) => void;
}) => (
  <DropdownMenuCheckboxItem
    checked={leads}
    onCheckedChange={(checked) => {
      onSet(leader, checked);
    }}
  >
    {status === "scheduled" && name !== null ? (
      <ReplayMask>{name}</ReplayMask>
    ) : (
      <ItemLeaders labeled leaders={[{ name, status }]} />
    )}
    {position === null ? null : (
      <span className="text-muted-foreground ml-auto truncate pl-4 text-xs font-normal">
        {position}
      </span>
    )}
  </DropdownMenuCheckboxItem>
);

/** Who leads an item, picked from the people on the plan. More than one can. */
export const ItemLeaderField = ({
  item,
  groups,
  onSet,
}: {
  item: PlanItem;
  groups: readonly TeamPositionGroup[];
  onSet: (leader: PlanItemLeader, leads: boolean) => void;
}) => {
  const leaders = itemLeaders(item, groups);
  const { likely, others } = leaderChoices(item, groups);
  if (likely.length + others.length === 0) {
    return null;
  }
  const rows = (choices: readonly LeaderChoice[]) =>
    choices.map((choice) => (
      <ChoiceRow
        key={`${choice.leader.kind}:${choice.leader.id}`}
        choice={choice}
        onSet={onSet}
      />
    ));
  return (
    <Field>
      <FieldLabel htmlFor={`pane-leader-${item.id}`}>Leader</FieldLabel>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              id={`pane-leader-${item.id}`}
              type="button"
              variant="input"
              className="w-full justify-between"
            />
          }
        >
          {leaders.length === 0 ? (
            "None"
          ) : (
            <ItemLeaders labeled leaders={leaders} className="truncate" />
          )}
          <HugeiconsIcon
            icon={UnfoldMoreIcon}
            strokeWidth={2}
            className="text-muted-foreground"
            aria-hidden
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-80 w-(--anchor-width)"
        >
          {rows(likely)}
          {likely.length === 0 || others.length === 0 ? null : (
            <DropdownMenuSeparator />
          )}
          {rows(others)}
        </DropdownMenuContent>
      </DropdownMenu>
    </Field>
  );
};
