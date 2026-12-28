import { orgCalendarDaysBetween } from "@pcobooster/planning-center-models/calendar";
import { planningCenterSongUrl } from "@pcobooster/planning-center-models/song-detail";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Ellipsis } from "@pcobooster/ui/icons";
import { useRef, useState } from "react";

import { MoveSongPopover } from "@/components/schedule/move-song-popover";
import { RepeatItemDialog } from "@/components/schedule/repeat-item";
import { SectionOrderPopover } from "@/components/schedule/section-order-popover";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { PopoverOpener } from "@/hooks/use-opened-from-menu";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlansAfter } from "@/hooks/use-plans-after";
import { useServiceTypes } from "@/hooks/use-service-types";
import { currentDate } from "@/lib/clock";
import type { SongMove } from "@/lib/plan-history";

interface PlanItemMenuProps {
  item: PlanItem;
  serviceTypeId: string | null;
  planId: string | null;
  planDate: Date;
  /** What a header has under it, to take off with it; null without any. */
  section: { readonly handleRemove: () => void } | null;
  onSetOrder: (order: readonly string[]) => void;
  /** Choose another song for the item's place. */
  onSwapSong: (itemId: string) => void;
  /** Take the song to another plan. */
  onMoveSong: (itemId: string, to: SongMove) => void;
  /** Put a second one under it; a header takes its section along. */
  onDuplicate: (itemId: string) => void;
  onRemove: (itemId: string) => void;
}

/** What only a song has: swapping it, its section order, and taking it to another day. */
const useSongActions = ({
  item,
  serviceTypeId,
  planId,
  planDate,
  onSetOrder,
  onSwapSong,
  onMoveSong,
}: PlanItemMenuProps) => {
  const anchor = useRef<HTMLButtonElement>(null);
  const order = useRef<PopoverOpener>(null);
  const move = useRef<PopoverOpener>(null);
  const { data: serviceTypes } = useServiceTypes();
  const timeZone = useOrganizationTimeZone();
  const { song } = item;
  const serviceType = serviceTypes?.find(({ id }) => id === serviceTypeId);
  // A song that was already sung stays where it was sung.
  const canMove =
    orgCalendarDaysBetween(planDate, currentDate(), timeZone) <= 0;
  const movable =
    song !== null && serviceType !== undefined && planId !== null && canMove
      ? { songId: song.id, serviceType, planId }
      : null;
  const hasOrder = item.arrangement !== null;
  return {
    anchor,
    items:
      song === null ? null : (
        <>
          <DropdownMenuItem
            onClick={() => {
              onSwapSong(item.id);
            }}
          >
            Swap song
          </DropdownMenuItem>
          {movable === null ? null : (
            <DropdownMenuItem
              onClick={() => {
                move.current?.open();
              }}
            >
              Move to another day
            </DropdownMenuItem>
          )}
          {hasOrder ? (
            <DropdownMenuItem
              onClick={() => {
                order.current?.open();
              }}
            >
              Section order
            </DropdownMenuItem>
          ) : null}
        </>
      ),
    popovers: (
      <>
        {movable === null ? null : (
          <MoveSongPopover
            {...movable}
            opener={move}
            anchor={anchor}
            onMove={(to) => {
              onMoveSong(item.id, to);
            }}
          />
        )}
        {hasOrder ? (
          <SectionOrderPopover
            opener={order}
            anchor={anchor}
            item={item}
            onSave={onSetOrder}
          />
        ) : null}
      </>
    ),
  };
};

/** Everything done to a row now and then, so its details start with what is read and changed most. */
export const PlanItemMenu = (props: PlanItemMenuProps) => {
  const { item, serviceTypeId, planId, section, onDuplicate, onRemove } = props;
  const { anchor, items, popovers } = useSongActions(props);
  const [repeating, setRepeating] = useState(false);
  const { later } = usePlansAfter(serviceTypeId, planId);
  const repeatable =
    item.song === null &&
    serviceTypeId !== null &&
    planId !== null &&
    later.length > 0
      ? { serviceTypeId, planId, later }
      : null;
  const hasSection = section !== null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={anchor}
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`More for ${item.title || "this item"}`}
            />
          }
        >
          <Ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {items}
          {repeatable === null ? null : (
            <DropdownMenuItem
              onClick={() => {
                setRepeating(true);
              }}
            >
              {hasSection ? "Use section on other plans" : "Use on other plans"}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => {
              onDuplicate(item.id);
            }}
          >
            {hasSection ? "Duplicate section" : "Duplicate"}
          </DropdownMenuItem>
          {item.song === null ? null : (
            <DropdownMenuItem
              render={
                <a
                  href={planningCenterSongUrl(item.song.id)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Open in Planning Center"
                />
              }
            >
              Open in Planning Center
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => {
              onRemove(item.id);
            }}
          >
            {hasSection ? "Remove header only" : "Remove"}
          </DropdownMenuItem>
          {hasSection ? (
            <DropdownMenuItem
              variant="destructive"
              onClick={section.handleRemove}
            >
              Remove section
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {popovers}
      {repeatable === null ? null : (
        <RepeatItemDialog
          source={{ item }}
          {...repeatable}
          open={repeating}
          onOpenChange={setRepeating}
        />
      )}
    </>
  );
};
