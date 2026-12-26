import { headerLabel } from "@pcobooster/planning-center-models/plan-item-labels";
import {
  numberedSteps,
  practiceSetlist,
  practiceSteps,
} from "@pcobooster/planning-center-models/practice";
import {
  itemChangeNote,
  removedSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { RemovedSongs } from "@/components/songs/removed-songs";
import { Item } from "@/components/ui/item";
import { Panel } from "@/components/ui/panel";
import { useBeenOnScreen } from "@/hooks/use-been-on-screen";
import type { IntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useSeenSongs } from "@/hooks/use-seen-songs";
import { cn } from "@/lib/utils";

/** The key a row shows: the plan's starting key for the song. */
const rowKey = (item: PlanItem): string | null => item.key?.startingKey ?? null;

/**
 * The run sheet as a setlist: songs and media are the steps, numbered in order but for backups;
 * other items stay listed (quieter) so the service still reads as a whole and can be opened too.
 */
export const PracticeSetlist = ({
  serviceTypeId,
  planId,
  items,
  currentId,
  onSelect,
  intentFor,
}: {
  serviceTypeId: string;
  planId: string;
  items: readonly PlanItem[];
  currentId: string | null;
  onSelect: (item: PlanItem) => void;
  /** Handlers that warm a song while the pointer rests on its row; null for other items. */
  intentFor: (item: PlanItem) => IntentPrefetchProps | null;
}) => {
  const { ref, beenOnScreen } = useBeenOnScreen<HTMLElement>();
  const seen = useSeenSongs(serviceTypeId, planId, beenOnScreen);
  const groups = practiceSetlist(items);
  const numbers = new Map(
    numberedSteps(items).map(({ id }, index) => [id, index + 1])
  );
  const stepIds = new Set(practiceSteps(items).map(({ id }) => id));
  return (
    <Panel render={<nav ref={ref} aria-label="Setlist" />}>
      {groups.map((group) => (
        <section
          key={group.header?.id ?? "before-first-header"}
          className="not-first:border-hairline flex flex-col not-first:border-t"
        >
          {group.header === null ? null : (
            <h2 className="bg-muted/40 flex min-h-10 items-center px-3.5 text-sm font-semibold">
              <span className="truncate">
                {headerLabel(group.header.title)}
              </span>
            </h2>
          )}
          <ul className="divide-hairline not-first:border-hairline flex flex-col divide-y not-first:border-t">
            {group.items.map((item) => {
              const number = numbers.get(item.id);
              const key = rowKey(item);
              const current = item.id === currentId;
              const change = itemChangeNote(item, seen);
              const label =
                key === null ? item.title : `${item.title}, key ${key}`;
              return (
                <li key={item.id}>
                  <Item
                    size="flush"
                    variant={current ? "selected" : "default"}
                    aria-current={current ? "true" : undefined}
                    render={
                      <button
                        type="button"
                        aria-label={
                          change === null ? label : `${label}. ${change}`
                        }
                        onClick={() => {
                          onSelect(item);
                        }}
                        {...intentFor(item)}
                      />
                    }
                  >
                    <span className="text-muted-foreground w-4 shrink-0 text-right text-xs tabular-nums">
                      {number ?? ""}
                    </span>
                    <span
                      className={cn(
                        "min-w-0 flex-1",
                        stepIds.has(item.id)
                          ? "font-medium"
                          : "text-muted-foreground"
                      )}
                    >
                      <span className="block truncate">{item.title}</span>
                      {change === null ? null : (
                        <span className="text-status-scheduled block text-xs font-normal">
                          {change}
                        </span>
                      )}
                    </span>
                    {key === null ? null : (
                      <span className="text-sm font-medium tabular-nums">
                        {key}
                      </span>
                    )}
                  </Item>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <RemovedSongs
        songs={removedSongs(seen)}
        className="border-hairline border-t px-3.5 py-2.5"
      />
    </Panel>
  );
};
