import type { TeamTiredness } from "@pcobooster/planning-center-models/tiredness";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { ChevronLeft, ChevronsUpDown, Search, X } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Item } from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import { MiddleTruncate } from "@/components/ui/middle-truncate";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** How many people who serve in this position are tired; nothing when no one is. */
const TiredCount = ({ tiredness }: { tiredness: TeamTiredness }) =>
  tiredness.tired === 0 ? null : (
    <span
      className={
        tiredness.wornOut ? "text-status-declined" : "text-muted-foreground"
      }
    >
      {tiredness.tired} of {tiredness.measured} tired
    </span>
  );

export const SelectedPositionHeader = ({
  slotControls,
  info,
  tiredness,
  showHistory,
  onShowHistoryChange,
  onOpenPicker,
  onBack,
  hasSlots,
  teamPositionsLoading,
  filter,
  onFilterChange,
}: {
  /** Controls for the position's slot count, beside its name. */
  slotControls?: ReactNode;
  info: {
    teamName: string;
    positionName: string;
    position: TeamPosition;
  } | null;
  tiredness: TeamTiredness;
  showHistory: boolean;
  onShowHistoryChange: (next: boolean) => void;
  onOpenPicker: () => void;
  onBack: () => void;
  hasSlots: boolean;
  teamPositionsLoading: boolean;
  filter: string;
  onFilterChange: (next: string) => void;
}) => {
  const isTemporaryPosition =
    !!info?.position.source && info.position.source !== "team_position";
  const nameLoading = info === null && teamPositionsLoading;

  return (
    <div className="flex shrink-0 flex-col gap-2 sm:gap-3 xl:flex-row xl:items-center">
      <div className="flex items-center gap-1 lg:hidden">
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="-ml-2 shrink-0 max-md:hidden"
          onClick={onBack}
          aria-label="Back to the whole lineup"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </Button>
        <Item
          size="row"
          className="-mx-1.5 min-w-0 flex-1 md:mx-0"
          render={
            <button
              type="button"
              disabled={!hasSlots || teamPositionsLoading}
              aria-label="Change position"
            />
          }
          onClick={onOpenPicker}
        >
          <span className="flex min-w-0 flex-col">
            <span
              className={cn(
                "block min-w-0",
                "text-lg leading-tight font-semibold tracking-tight",
                isTemporaryPosition && "italic"
              )}
            >
              {nameLoading ? (
                <Skeleton variant="control" className="my-0.5 h-5 w-36" />
              ) : (
                <MiddleTruncate text={info?.positionName ?? "Position"} />
              )}
            </span>
            {info ? (
              <span className="text-muted-foreground truncate text-xs">
                {info.teamName}
                {tiredness.tired === 0 ? null : " · "}
                <TiredCount tiredness={tiredness} />
              </span>
            ) : null}
          </span>
          <ChevronsUpDown
            className="text-muted-foreground size-4 shrink-0"
            aria-hidden
          />
        </Item>
        {slotControls}
      </div>

      <div className="flex min-w-0 items-center gap-3 max-lg:hidden xl:flex-1">
        {nameLoading ? (
          <Skeleton variant="control" className="h-7 w-40" />
        ) : (
          <div className="flex min-w-0 flex-col">
            <p
              className={cn(
                "truncate text-2xl leading-tight font-semibold tracking-tight",
                isTemporaryPosition && "italic"
              )}
            >
              {info?.positionName ?? "Position"}
            </p>
            <span className="truncate text-xs tabular-nums">
              <TiredCount tiredness={tiredness} />
            </span>
          </div>
        )}
        {slotControls}
      </div>

      <div className="flex items-center gap-3">
        <InputGroup className="w-full flex-1 sm:max-w-sm xl:w-44 xl:flex-none">
          <InputGroupAddon>
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            enterKeyHint="search"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={filter}
            onChange={(event) => {
              onFilterChange(event.target.value);
            }}
            placeholder="Filter people"
            aria-label="Filter people"
          />
          {filter ? (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-xs"
                aria-label="Clear filter"
                onClick={() => {
                  onFilterChange("");
                }}
              >
                <X />
              </InputGroupButton>
            </InputGroupAddon>
          ) : null}
        </InputGroup>
        <Label className="shrink-0">
          <Switch
            size="sm"
            checked={showHistory}
            onCheckedChange={onShowHistoryChange}
          />
          History
        </Label>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="shrink-0 max-lg:hidden"
          onClick={onBack}
          aria-label="Back to the whole lineup"
        >
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
};
