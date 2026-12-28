import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { Plus } from "@pcobooster/ui/icons";
import { useEffect, useRef, useState } from "react";

import { CommandRetry } from "@/components/command-retry";
import { PositionPickerIcon } from "@/components/schedule/position-picker-icon";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Skeleton } from "@/components/ui/skeleton";
import type { NewPersonPosition } from "@/hooks/use-person-positions";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { useServiceTypePositions } from "@/hooks/use-service-type-positions";
import { isWaiting } from "@/lib/is-waiting";
import { readFailureOf } from "@/lib/load-failure";
import { positionsToGive } from "@/lib/person-positions";

const SKELETON_WIDTHS = ["7rem", "5rem", "8rem"];

const PositionChoices = ({
  serviceTypes,
  firstServiceTypeId,
  heldIds,
  onChoose,
}: {
  serviceTypes: readonly ServiceType[];
  firstServiceTypeId: string;
  heldIds: ReadonlySet<string>;
  onChoose: (position: NewPersonPosition) => void;
}) => {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const serviceTypeId = pickedId ?? firstServiceTypeId;
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { canScheduleTeam } = usePlanControls(serviceTypeId);
  const positions = useServiceTypePositions(serviceTypeId, true);
  const failure = readFailureOf([positions]);
  const offered = positionsToGive(positions.data ?? [], {
    heldIds,
    canScheduleTeam,
    search,
  });

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <Command shouldFilter={false}>
      {serviceTypes.length > 1 ? (
        <div className="p-1">
          <NativeSelect
            aria-label="Service type"
            className="w-full"
            value={serviceTypeId}
            onChange={(event) => {
              setPickedId(event.target.value);
            }}
          >
            {serviceTypes.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      ) : null}
      <CommandInput
        ref={inputRef}
        value={search}
        onValueChange={setSearch}
        placeholder="Search positions"
      />
      <CommandList>
        {isWaiting(positions)
          ? SKELETON_WIDTHS.map((width) => (
              <div key={width} className="px-3 py-2.5">
                <Skeleton variant="text" className="h-3.5" width={width} />
              </div>
            ))
          : null}
        {offered.map(({ teamId, teamName, positions: open }) => (
          <CommandGroup key={teamId} heading={teamName}>
            {open.map(({ id, name }) => (
              <CommandItem
                key={id}
                value={id}
                onSelect={() => {
                  onChoose({
                    positionId: id,
                    positionName: name,
                    teamId,
                    teamName,
                    serviceTypeId,
                  });
                }}
              >
                <PositionPickerIcon teamName={teamName} positionName={name} />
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
        {positions.data === undefined ? null : (
          <CommandEmpty>No positions found</CommandEmpty>
        )}
      </CommandList>
    </Command>
  );
};

/** Gives someone a position, so they can be scheduled in it from now on. */
export const AddPersonPosition = (
  props: Parameters<typeof PositionChoices>[0]
) => {
  const [open, setOpen] = useState(false);
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger render={<Button variant="ghost" size="sm" />}>
        <Plus aria-hidden data-icon="inline-start" />
        Add
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title="Add a position"
        align="end"
        className="w-[min(18rem,calc(100vw-2rem))]"
      >
        <PositionChoices
          {...props}
          onChoose={(position) => {
            setOpen(false);
            props.onChoose(position);
          }}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
