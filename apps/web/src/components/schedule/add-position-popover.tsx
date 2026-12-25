import { positionsToAdd } from "@pcobooster/planning-center-models/add-position";
import type { NewPosition } from "@pcobooster/planning-center-models/add-position";
import type { SlotRef } from "@pcobooster/planning-center-models/scheduling-notifications";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { CommandRetry } from "@/components/command-retry";
import { PositionPickerIcon } from "@/components/schedule/position-picker-icon";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useServiceTypePositions } from "@/hooks/use-service-type-positions";
import { isWaiting } from "@/lib/is-waiting";
import { readFailureOf } from "@/lib/load-failure";

/** Shows a position on the plan, and returns where to pick people for it. */
export type AddPosition = (position: NewPosition) => SlotRef | null;

interface PositionSource {
  serviceTypeId: string;
  /** The plan's teams, whose positions aren't offered again. */
  groups: readonly TeamPositionGroup[];
  /** Offers one team's positions, or a typed name. Without it, those of teams not on the plan. */
  team?: Pick<TeamPositionGroup, "teamId" | "teamName">;
}

const SKELETON_WIDTHS = ["7rem", "5rem", "8rem"];

const PositionChoices = ({
  serviceTypeId,
  groups,
  team,
  onChoose,
}: PositionSource & { onChoose: (position: NewPosition) => void }) => {
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const positions = useServiceTypePositions(serviceTypeId, true);
  const failure = readFailureOf([positions]);
  const offered = positionsToAdd(positions.data ?? [], groups, {
    teamId: team?.teamId ?? null,
    search,
  });
  const typed = search.trim();
  const isListed = offered.some((group) =>
    group.positions.some(
      ({ name }) => name.toLowerCase() === typed.toLowerCase()
    )
  );

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  if (
    team === undefined &&
    typed === "" &&
    positions.data !== undefined &&
    offered.length === 0
  ) {
    return (
      <p className="text-muted-foreground px-3 py-4 text-center text-sm">
        Every team is on this plan
      </p>
    );
  }

  return (
    <Command shouldFilter={false}>
      <CommandInput
        ref={inputRef}
        value={search}
        onValueChange={setSearch}
        placeholder={team === undefined ? "Search positions" : "Position name"}
      />
      <CommandList className="max-h-72">
        {isWaiting(positions)
          ? SKELETON_WIDTHS.map((width) => (
              <div key={width} className="px-3 py-2.5">
                <Skeleton variant="text" className="h-3.5" width={width} />
              </div>
            ))
          : null}
        {offered.map((group) => (
          <CommandGroup
            key={group.teamId}
            heading={team === undefined ? group.teamName : undefined}
          >
            {group.positions.map(({ id, name }) => (
              <CommandItem
                key={id}
                value={id}
                onSelect={() => {
                  onChoose({
                    teamId: group.teamId,
                    teamName: group.teamName,
                    name,
                    id,
                  });
                }}
              >
                <PositionPickerIcon
                  teamName={group.teamName}
                  positionName={name}
                />
                <span className="min-w-0 flex-1 truncate">{name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        {failure === null ? null : (
          <CommandRetry
            value="try-again"
            label="Couldn’t load positions"
            failure={failure}
          />
        )}
        {team === undefined || typed === "" || isListed ? null : (
          <CommandItem
            value="typed-name"
            onSelect={() => {
              onChoose({ ...team, name: typed });
            }}
          >
            <Plus aria-hidden />
            <span className="min-w-0 flex-1 truncate">Add “{typed}”</span>
          </CommandItem>
        )}
        {positions.data === undefined ||
        (team !== undefined && typed !== "") ? null : (
          <CommandEmpty>
            {typed === ""
              ? "Every position is on this plan"
              : "No positions found"}
          </CommandEmpty>
        )}
      </CommandList>
    </Command>
  );
};

/** Picks a position the plan doesn't have yet, then opens it to choose its people. */
export const AddPositionPopover = ({
  onAddPosition,
  onSelectPosition,
  trigger,
  children,
  align = "start",
  ...source
}: PositionSource & {
  onAddPosition: AddPosition;
  onSelectPosition: (slot: SlotRef) => void;
  trigger: ReactElement;
  children: ReactNode;
  align?: ComponentProps<typeof ResponsivePopoverContent>["align"];
}) => {
  const [open, setOpen] = useState(false);
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger render={trigger}>
        {children}
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title={source.team === undefined ? "Add team" : "Add position"}
        align={align}
        side="bottom"
        sideOffset={6}
        className="w-[min(18rem,calc(100vw-2rem))]"
      >
        <PositionChoices
          {...source}
          onChoose={(position) => {
            const slot = onAddPosition(position);
            if (slot !== null) {
              setOpen(false);
              onSelectPosition(slot);
            }
          }}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
