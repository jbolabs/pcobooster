import { SCHEDULE_PREFERENCES } from "@pcobooster/contracts/http/people-schemas";
import type {
  PersonPosition,
  PositionPreference,
} from "@pcobooster/contracts/http/people-schemas";
import { Check, Trash } from "@pcobooster/ui/icons";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import {
  SelectionPickerOption,
  SelectionPickerShell,
} from "@/components/ui/selection-picker";
import { usePersistOnClosePopover } from "@/hooks/use-persist-on-close-popover";
import { preferenceLabel } from "@/lib/person-positions";

const WEEKS_OF_MONTH = [1, 2, 3, 4, 5];
const SIMPLE_PREFERENCES = SCHEDULE_PREFERENCES.filter(
  (preference) => preference !== "Choose Weeks"
);

/** How often someone serves in one position, and the way to take it from them. */
export const PositionEditor = ({
  position,
  disabled,
  onChange,
  onRemove,
}: {
  position: PersonPosition;
  disabled: boolean;
  onChange: (preference: PositionPreference) => void;
  onRemove: () => void;
}) => {
  const [weeks, setWeeks] = useState<readonly number[]>([]);
  // The weeks save together as it closes; anything else saves as it is chosen.
  const { open, setOpen, handleOpenChange } = usePersistOnClosePopover({
    onOpen: () => {
      setWeeks(position.preferredWeeks);
    },
    onClose: () => {
      const picked = weeks.toSorted((a, b) => a - b);
      if (
        picked.length > 0 &&
        picked.join(",") !== position.preferredWeeks.join(",")
      ) {
        onChange({
          schedulePreference: "Choose Weeks",
          preferredWeeks: picked,
        });
      }
    },
  });
  const label = preferenceLabel(
    position.schedulePreference,
    position.preferredWeeks
  );
  const chosen = weeks.length === 0 ? position.schedulePreference : null;
  return (
    <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
      <ResponsivePopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="-mr-2 pointer-coarse:mr-0"
            disabled={disabled}
            aria-label={`${position.positionName}: ${label}`}
          />
        }
      >
        {label}
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title={position.positionName}
        align="end"
        className="w-64"
      >
        <div className="flex flex-col p-1.5 text-sm max-md:pt-0">
          {SIMPLE_PREFERENCES.map((preference) => (
            <SelectionPickerOption
              key={preference}
              selected={chosen === preference}
              onClick={() => {
                setOpen(false);
                if (position.schedulePreference !== preference) {
                  onChange({
                    schedulePreference: preference,
                    preferredWeeks: [],
                  });
                }
              }}
            >
              <span className="flex-1">{preference}</span>
              {chosen === preference ? (
                <Check aria-hidden className="size-4 self-center" />
              ) : null}
            </SelectionPickerOption>
          ))}
          <fieldset className="px-3 py-2">
            <legend className="text-muted-foreground mb-1.5">
              Weeks of the month
            </legend>
            <SelectionPickerShell layout="segment">
              {WEEKS_OF_MONTH.map((week) => (
                <SelectionPickerOption
                  key={week}
                  layout="segment"
                  aria-label={`Week ${week}`}
                  selected={weeks.includes(week)}
                  onClick={() => {
                    setWeeks(
                      weeks.includes(week)
                        ? weeks.filter((other) => other !== week)
                        : [...weeks, week]
                    );
                  }}
                >
                  {week}
                </SelectionPickerOption>
              ))}
            </SelectionPickerShell>
          </fieldset>
          <Button
            variant="ghost-destructive"
            onClick={() => {
              setOpen(false);
              onRemove();
            }}
          >
            <Trash />
            Remove
          </Button>
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
