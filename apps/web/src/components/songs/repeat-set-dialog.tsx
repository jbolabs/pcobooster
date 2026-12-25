import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import { songsSung } from "@pcobooster/planning-center-models/recent-sets";
import type {
  DatedPlan,
  SungItem,
} from "@pcobooster/planning-center-models/recent-sets";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useQueries } from "@tanstack/react-query";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { useAddSongsToSet } from "@/hooks/use-add-songs-to-set";
import { useMutateOnce } from "@/hooks/use-mutate-once";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { usePlanServices } from "@/hooks/use-plan-services";

const NO_ITEMS: readonly PlanItem[] = [];

const songIdsOf = (items: readonly PlanItem[]) =>
  new Set(items.flatMap(({ song }) => (song === null ? [] : [song.id])));

const RepeatSetForm = ({
  songs,
  set,
  sets,
  serviceTypeId,
  timeZone,
  onClose,
}: {
  songs: readonly SungItem[];
  set: DatedPlan;
  sets: readonly [DatedPlan, ...DatedPlan[]];
  serviceTypeId: string;
  timeZone: string;
  onClose: () => void;
}) => {
  const id = useId();
  const setItems = useQueries({
    queries: sets.map((plan) =>
      createPlanItemsQueryOptions(serviceTypeId, plan.id)
    ),
    combine: (results) => results.map(({ data }) => data),
  });
  const [planId, setPlanId] = useState(
    () =>
      sets.find((_plan, index) => {
        const items = setItems[index];
        return items !== undefined && songIdsOf(items).size === 0;
      })?.id ?? sets[0].id
  );
  const [choices, setChoices] = useState<ReadonlyMap<string, boolean>>(
    () => new Map()
  );
  const target = sets.find((plan) => plan.id === planId) ?? sets[0];
  const planned = setItems[sets.indexOf(target)];
  const plannedIds = songIdsOf(planned ?? []);
  const chosen = songs.filter(
    ({ song }) => choices.get(song.id) ?? !plannedIds.has(song.id)
  );
  const chosenIds = songIdsOf(chosen);
  const { services, timeId, choose } = usePlanServices(
    serviceTypeId,
    target.id,
    planned ?? NO_ITEMS
  );
  const add = useAddSongsToSet(
    { serviceTypeId, planId: target.id, timeId },
    formatCalendarDateLabel(target.sortDate, timeZone, "monthDay")
  );
  const addOnce = useMutateOnce(add);
  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (chosen.length === 0 || planned === undefined) {
          return;
        }
        addOnce(
          chosen.map((earlier) => ({
            song: { ...earlier.song, hidden: false },
            earlier,
            optimisticItemId: `optimistic-song-${earlier.song.id}-${crypto.randomUUID()}`,
          }))
        );
        onClose();
      }}
    >
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>
          Use {formatCalendarDateLabel(set.sortDate, timeZone, "monthDay")}{" "}
          again
        </ResponsiveDialogTitle>
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain max-md:px-4">
        <Field>
          <FieldLabel htmlFor={`${id}-plan`}>Add to</FieldLabel>
          <NativeSelect
            id={`${id}-plan`}
            className="w-full"
            value={target.id}
            onChange={(event) => {
              setPlanId(event.target.value);
            }}
          >
            {sets.map((plan) => (
              <NativeSelectOption key={plan.id} value={plan.id}>
                {formatCalendarDateLabel(
                  plan.sortDate,
                  timeZone,
                  "weekdayMonthDay"
                )}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        {timeId === null ? null : (
          <Field>
            <FieldLabel htmlFor={`${id}-service`}>Service</FieldLabel>
            <NativeSelect
              id={`${id}-service`}
              className="w-full"
              value={timeId}
              onChange={(event) => {
                choose(event.target.value);
              }}
            >
              {services.map((service) => (
                <NativeSelectOption key={service.timeId} value={service.timeId}>
                  {service.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        )}
        <ul className="flex flex-col">
          {songs.map(({ id: itemId, title, song, key }) => (
            <li key={itemId}>
              <Label className="min-h-11">
                <Checkbox
                  className="mx-1"
                  checked={chosenIds.has(song.id)}
                  onCheckedChange={(checked) => {
                    setChoices(new Map(choices).set(song.id, checked));
                  }}
                />
                <span className="min-w-0 flex-1 truncate leading-normal">
                  {title}
                </span>
                {plannedIds.has(song.id) ? (
                  <span className="text-muted-foreground shrink-0 font-normal">
                    Already on it
                  </span>
                ) : null}
                <span className="shrink-0 tabular-nums">{keyLabelOf(key)}</span>
              </Label>
            </li>
          ))}
        </ul>
      </div>
      <ResponsiveDialogFooter>
        <Button
          type="submit"
          disabled={chosen.length === 0 || planned === undefined}
        >
          {chosen.length === 1 ? "Add 1 song" : `Add ${chosen.length} songs`}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
};

/** Puts a played set's songs on a coming plan, in the keys they were sung in. */
export const RepeatSetDialog = ({
  open,
  onOpenChange,
  items,
  ...form
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Everything on the played set. */
  items: readonly PlanItem[];
  set: DatedPlan;
  /** The sets coming up, soonest first. */
  sets: readonly [DatedPlan, ...DatedPlan[]];
  serviceTypeId: string;
  timeZone: string;
}) => (
  <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
    <ResponsiveDialogContent desktopClassName="sm:max-w-md">
      {open ? (
        <RepeatSetForm
          {...form}
          songs={songsSung(items)}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      ) : null}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);
