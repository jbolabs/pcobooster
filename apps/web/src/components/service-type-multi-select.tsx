import { UnfoldMoreIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { useId, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandList,
} from "@/components/ui/command";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import {
  SelectionPickerCheckbox,
  SelectionPickerCommandItem,
} from "@/components/ui/selection-picker";

interface ServiceTypeMultiSelectProps {
  options: ServiceType[];
  selectedIds: string[];
  onChange: (selectedIds: string[]) => void;
}

const buildLabel = (options: ServiceType[], selectedIds: string[]) => {
  if (options.length === 0) {
    return "All types";
  }
  if (selectedIds.length === options.length) {
    return "All types";
  }
  if (selectedIds.length === 0) {
    return "None";
  }

  const selectedIdSet = new Set(selectedIds);
  const selectedNames: string[] = [];
  for (const option of options) {
    if (selectedIdSet.has(option.id)) {
      selectedNames.push(option.name);
    }
  }

  if (selectedNames.length === 1) {
    return selectedNames[0] ?? "1 selected";
  }
  if (selectedNames.length <= 2) {
    return selectedNames.join(", ");
  }
  return `${selectedNames.length} selected`;
};

export const ServiceTypeMultiSelect = ({
  options,
  selectedIds,
  onChange,
}: ServiceTypeMultiSelectProps) => {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const label = useMemo(
    () => buildLabel(options, selectedIds),
    [options, selectedIds]
  );
  const allIds = useMemo(() => options.map((option) => option.id), [options]);
  const allSelected =
    options.length > 0 && selectedIds.length === options.length;
  const selectedCountLabel = allSelected
    ? "All selected"
    : `${selectedIds.length} selected`;

  const toggleOption = (id: string) => {
    if (selectedSet.has(id)) {
      onChange(selectedIds.filter((selectedId) => selectedId !== id));
      return;
    }

    onChange([...selectedIds, id]);
  };

  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        render={
          <Button
            type="button"
            variant="input"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={listId}
            aria-label="Filter service types"
            className="w-full justify-between"
          />
        }
      >
        <span className="truncate text-left">{label}</span>
        <HugeiconsIcon
          icon={UnfoldMoreIcon}
          strokeWidth={2}
          className="text-muted-foreground pointer-events-none size-4 shrink-0"
          aria-hidden
        />
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title="Service types"
        className="w-[420px] max-w-[calc(100vw-2rem)]"
        align="start"
        initialFocus={searchRef}
      >
        <div className="flex items-center justify-between px-3 pt-2">
          <span className="text-muted-foreground text-xs">
            {selectedCountLabel}
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                onChange(allIds);
              }}
              disabled={allSelected}
            >
              All
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                onChange([]);
              }}
              disabled={selectedIds.length === 0}
            >
              Clear
            </Button>
          </div>
        </div>
        <Command>
          <CommandInput ref={searchRef} placeholder="Search service types" />
          <CommandList id={listId}>
            <CommandEmpty>No service types found.</CommandEmpty>
            <CommandGroup>
              {options.map((option) => {
                const selected = selectedSet.has(option.id);

                return (
                  <SelectionPickerCommandItem
                    key={option.id}
                    selected={selected}
                    value={`${option.name} ${option.id}`}
                    onSelect={() => {
                      toggleOption(option.id);
                    }}
                  >
                    <SelectionPickerCheckbox selected={selected} />
                    <span className="min-w-0 flex-1 truncate">
                      {option.name}
                    </span>
                  </SelectionPickerCommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
