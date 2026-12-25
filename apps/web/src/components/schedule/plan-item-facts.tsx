import {
  formatDuration,
  keyLabelOf,
} from "@pcobooster/planning-center-models/plan-overview";
import { tempoLabel } from "@pcobooster/planning-center-models/song-library";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { ItemMissingSections } from "@/components/schedule/missing-sections";
import { TeamNotes } from "@/components/schedule/team-notes";

const lengthOf = ({ length }: PlanItem): string | null =>
  length === null || length <= 0 ? null : formatDuration(length);

/** The song's key on a run sheet that is only read. */
export const ItemKey = ({ item }: { item: PlanItem }) =>
  item.key === null ? null : (
    <span className="px-2 text-sm font-medium tabular-nums">
      <span className="sr-only">Key </span>
      {keyLabelOf(item.key) ?? item.key.name}
    </span>
  );

/** The item's length on a run sheet that is only read. */
export const ItemLength = ({ item }: { item: PlanItem }) => (
  <span className="text-muted-foreground pl-2.75 text-xs tabular-nums">
    {lengthOf(item)}
  </span>
);

const WHEN_LABELS = {
  pre: "Before the service",
  during: null,
  post: "After the service",
} as const;

/** An item's details for someone who can’t edit the plan: only what has been filled in. */
export const PlanItemFacts = ({ item }: { item: PlanItem }) => {
  const isHeader = item.itemType === "header";
  const facts = [
    {
      label: "Key",
      value: item.key === null ? null : (keyLabelOf(item.key) ?? item.key.name),
    },
    { label: "Arrangement", value: item.arrangement?.name ?? null },
    {
      label: "Tempo",
      value: item.arrangement === null ? null : tempoLabel(item.arrangement),
    },
    { label: "Length", value: isHeader ? null : lengthOf(item) },
    {
      label: "When",
      value: isHeader ? null : WHEN_LABELS[item.servicePosition],
    },
  ].filter(({ value }) => value !== null && value !== "");
  return (
    <>
      {facts.length === 0 ? null : (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
          {facts.map(({ label, value }) => (
            <div
              key={label}
              className="col-span-full grid grid-cols-subgrid tabular-nums"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {item.song === null ? null : <ItemMissingSections item={item} />}
      {item.description === "" ? null : (
        <p className="text-sm whitespace-pre-line">{item.description}</p>
      )}
      <TeamNotes notes={item.notes ?? []} />
    </>
  );
};
