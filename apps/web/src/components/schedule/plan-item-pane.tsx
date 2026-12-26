import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { orgCalendarDaysBetween } from "@pcobooster/planning-center-models/calendar";
import { itemLeaders } from "@pcobooster/planning-center-models/item-leaders";
import { appendNote } from "@pcobooster/planning-center-models/key-transition-advice";
import { ranLabel } from "@pcobooster/planning-center-models/plan-item-cues";
import {
  buildDraft,
  NONE_VALUE,
  parseLengthText,
  pickKeyId,
  synchronizeDraftWithSongOptions,
} from "@pcobooster/planning-center-models/plan-item-draft";
import type { DraftState } from "@pcobooster/planning-center-models/plan-item-draft";
import type { PlanItemEdit } from "@pcobooster/planning-center-models/plan-item-edit";
import { planItemArrangementOf } from "@pcobooster/planning-center-models/plan-item-order";
import {
  formatDuration,
  keyOptionLabelOf,
} from "@pcobooster/planning-center-models/plan-overview";
import type { KeyTransition } from "@pcobooster/planning-center-models/plan-set-insights";
import { planningCenterSongUrl } from "@pcobooster/planning-center-models/song-detail";
import {
  describeKeyChange,
  tempoLabel,
} from "@pcobooster/planning-center-models/song-library";
import type { PreviousSong } from "@pcobooster/planning-center-models/song-library";
import type {
  ArrangementOption,
  KeyOption,
  PlanItem,
  PlanItemArrangement,
  SongOptionSet,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { isOffUsualLength } from "@pcobooster/planning-center-models/usual-length";
import { useHotkey } from "@tanstack/react-hotkeys";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  CalendarArrowUp,
  CopyPlus,
  ChevronRight,
  ExternalLink,
  Music,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ComponentProps, ReactNode } from "react";

import { InlineRetry } from "@/components/inline-retry";
import type { ReadQueryState } from "@/components/query-data-boundary";
import { ItemLeaderField } from "@/components/schedule/item-leader-field";
import { ItemLeaders } from "@/components/schedule/item-leaders";
import { KeyTransitionPopover } from "@/components/schedule/key-transition-popover";
import { ItemMissingSections } from "@/components/schedule/missing-sections";
import { MoveSongPopover } from "@/components/schedule/move-song-popover";
import { NotSaved } from "@/components/schedule/not-saved";
import { PlanItemFiles } from "@/components/schedule/plan-files-browser";
import { PlanItemFacts } from "@/components/schedule/plan-item-facts";
import { RepeatItem } from "@/components/schedule/repeat-item";
import { SectionOrderField } from "@/components/schedule/section-order-field";
import { SongHistory } from "@/components/schedule/song-history";
import { TeamNoteFields } from "@/components/schedule/team-note-fields";
import { SongLink } from "@/components/songs/song-link";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { HoverLabel } from "@/components/ui/hover-card";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { ResponsivePopoverTrigger } from "@/components/ui/responsive-popover";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { RefusedText } from "@/hooks/use-refused-text";
import { useSavedField } from "@/hooks/use-saved-field";
import { useServiceTypes } from "@/hooks/use-service-types";
import type { SetLeaderInput } from "@/hooks/use-set-item-leader";
import type { SetNoteInput } from "@/hooks/use-set-item-note";
import type { SetOrderInput } from "@/hooks/use-set-item-order";
import { useSongOptions } from "@/hooks/use-song-options";
import { useUsualLength } from "@/hooks/use-usual-length";
import { currentDate } from "@/lib/clock";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import type { LoadFailure } from "@/lib/load-failure";
import type { SongMove } from "@/lib/plan-history";
import { runQuietly } from "@/lib/run-quietly";
import { cn } from "@/lib/utils";

/** History rows shown before "Show all" once the section is open. */
const HISTORY_PREVIEW_ROWS = 6;

const optimisticArrangementOf = (
  arrangement: ArrangementOption | undefined
): PlanItemArrangement | null =>
  arrangement === undefined ? null : planItemArrangementOf(arrangement);

interface PlanItemPaneProps {
  item: PlanItem;
  serviceTypeId: string | null;
  planId: string | null;
  /** The plan's service date, which the song's history is counted from. */
  planDate: Date;
  /** The song this one follows in its section. */
  previousSong: PreviousSong | null;
  transition: KeyTransition | null;
  /** The plan's team, which names who leads the item. */
  teamPositionsQuery: ReadQueryState<TeamPositionGroup[]>;
  /** Without it the details only read. */
  canEdit: boolean;
  /** A row just added: its title is selected so typing names it. */
  focusTitle: boolean;
  /** Rejects when Planning Center refuses the change. */
  onSave: (input: PlanItemEdit) => Promise<void>;
  /** Text a save was refused for, which outlives this pane. */
  refused: RefusedText;
  onSetNote: (input: SetNoteInput) => Promise<void>;
  onSetLeader: (input: SetLeaderInput) => Promise<void>;
  onSetOrder: (input: SetOrderInput) => Promise<void>;
  onChangeKey: (
    item: PlanItem,
    arrangement: ArrangementOption,
    key: KeyOption
  ) => void;
  /** Choose another song for the item's place. */
  onSwapSong: (itemId: string) => void;
  /** Take the song to another plan. */
  onMoveSong: (itemId: string, to: SongMove) => void;
  /** Put a second one under it; a header takes its section along. */
  onDuplicate: (itemId: string) => void;
  onRemove: (itemId: string) => void;
  /** What a header has under it, to take off with it; null without any. */
  section: { readonly handleRemove: () => void } | null;
  /** Open one of the item's files in the file dialog. */
  onOpenFile: (file: PlanFile) => void;
  /** Close the pane; Escape does too, handing the keyboard back to the run sheet. */
  onClose: () => void;
  /** Inside the narrow-screen sheet, which already draws the surface. */
  inSheet?: boolean;
  className?: string;
}

const TitleField = ({
  item,
  focusTitle,
  refusedTitle,
  onSaveTitle,
}: Pick<PlanItemPaneProps, "item" | "focusTitle"> & {
  refusedTitle: string | undefined;
  onSaveTitle: (title: string) => void;
}) => {
  const titleRef = useRef<HTMLInputElement>(null);
  const field = useSavedField<HTMLInputElement>(
    refusedTitle ?? item.title,
    onSaveTitle
  );
  useEffect(() => {
    if (focusTitle) {
      titleRef.current?.focus();
      titleRef.current?.select();
    }
  }, [focusTitle]);
  return (
    <>
      <Input
        ref={titleRef}
        aria-label="Title"
        enterKeyHint="done"
        key={field.key}
        {...field.props}
        aria-invalid={refusedTitle === undefined ? undefined : true}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur();
          }
        }}
      />
      <NotSaved text={refusedTitle} onRetry={onSaveTitle} />
    </>
  );
};

/** Takes a song that wasn't sung yet to another day, from the button the layout has room for. */
const MoveSong = ({
  item,
  serviceTypeId,
  planId,
  planDate,
  onMoveSong,
  trigger,
}: Pick<
  PlanItemPaneProps,
  "item" | "serviceTypeId" | "planId" | "planDate" | "onMoveSong"
> & {
  trigger: ReactNode;
}) => {
  const { data: serviceTypes } = useServiceTypes();
  const timeZone = useOrganizationTimeZone();
  const serviceType = serviceTypes?.find(({ id }) => id === serviceTypeId);
  if (
    serviceType === undefined ||
    planId === null ||
    item.song === null ||
    orgCalendarDaysBetween(planDate, currentDate(), timeZone) > 0
  ) {
    return null;
  }
  return (
    <MoveSongPopover
      songId={item.song.id}
      serviceType={serviceType}
      planId={planId}
      trigger={trigger}
      onMove={(to) => {
        onMoveSong(item.id, to);
      }}
    />
  );
};

const PaneHeader = ({
  item,
  canEdit,
  focusTitle,
  refusedTitle,
  onSaveTitle,
  onSwapSong,
  onDuplicate,
  onRemove,
  onClose,
  section,
  inSheet,
  ...move
}: Pick<
  PlanItemPaneProps,
  | "item"
  | "canEdit"
  | "focusTitle"
  | "serviceTypeId"
  | "planId"
  | "planDate"
  | "onSwapSong"
  | "onMoveSong"
  | "onDuplicate"
  | "onRemove"
  | "onClose"
  | "section"
> & {
  refusedTitle: string | undefined;
  onSaveTitle: (title: string) => void;
  inSheet: boolean;
}) => (
  <CardHeader>
    {item.song ? (
      <>
        <CardTitle>
          <SongLink
            songId={item.song.id}
            arrangementId={item.arrangement?.id ?? null}
            keyId={item.key?.id ?? null}
          >
            {item.song.title}
          </SongLink>
        </CardTitle>
        {item.song.author === "" ? null : (
          <CardDescription>
            <span className="line-clamp-1">{item.song.author}</span>
          </CardDescription>
        )}
      </>
    ) : (
      <CardTitle>
        {canEdit ? (
          <TitleField
            item={item}
            focusTitle={focusTitle}
            refusedTitle={refusedTitle}
            onSaveTitle={onSaveTitle}
          />
        ) : (
          item.title || "Untitled item"
        )}
      </CardTitle>
    )}
    {inSheet ? null : (
      <CardAction className="flex items-center">
        {item.song ? (
          <HoverLabel
            label="Open in Planning Center"
            trigger={
              <a
                href={planningCenterSongUrl(item.song.id)}
                target="_blank"
                rel="noreferrer"
                aria-label="Open in Planning Center"
                className={buttonVariants({
                  variant: "ghost",
                  size: "icon-sm",
                })}
              />
            }
          >
            <ExternalLink />
          </HoverLabel>
        ) : null}
        {canEdit && item.song ? (
          <HoverLabel
            label="Swap song"
            trigger={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Swap song"
                onClick={() => {
                  onSwapSong(item.id);
                }}
              />
            }
          >
            <ArrowLeftRight />
          </HoverLabel>
        ) : null}
        {canEdit ? (
          <MoveSong
            item={item}
            {...move}
            trigger={
              <HoverLabel
                label="Move to another day"
                trigger={
                  <ResponsivePopoverTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Move to another day"
                      />
                    }
                  />
                }
              >
                <CalendarArrowUp />
              </HoverLabel>
            }
          />
        ) : null}
        {canEdit ? (
          <RepeatItem
            item={item}
            serviceTypeId={move.serviceTypeId}
            planId={move.planId}
            isSection={section !== null}
            shownIn="pane"
          />
        ) : null}
        {canEdit ? (
          <HoverLabel
            label={section === null ? "Duplicate" : "Duplicate section"}
            trigger={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={
                  section === null ? "Duplicate" : "Duplicate section"
                }
                onClick={() => {
                  onDuplicate(item.id);
                }}
              />
            }
          >
            <CopyPlus />
          </HoverLabel>
        ) : null}
        {canEdit ? (
          <HoverLabel
            label="Remove"
            trigger={
              <Button
                type="button"
                variant="ghost-destructive"
                size="icon-sm"
                aria-label={`Remove ${item.title || "this item"}`}
                onClick={() => {
                  onRemove(item.id);
                }}
              />
            }
          >
            <Trash2 />
          </HoverLabel>
        ) : null}
        <HoverLabel
          label="Close"
          trigger={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close details"
              onClick={onClose}
            />
          }
        >
          <X />
        </HoverLabel>
      </CardAction>
    )}
  </CardHeader>
);

/** On a phone, the pane's actions as full-width buttons at the bottom of the sheet. */
const SheetActions = ({
  item,
  canEdit,
  onSwapSong,
  onDuplicate,
  onRemove,
  section,
  ...move
}: Pick<
  PlanItemPaneProps,
  | "item"
  | "canEdit"
  | "serviceTypeId"
  | "planId"
  | "planDate"
  | "onSwapSong"
  | "onMoveSong"
  | "onDuplicate"
  | "onRemove"
  | "section"
>) => {
  const songsEnabled = useFeatureEnabled("chordCharts");
  return item.song === null && !canEdit ? null : (
    <CardFooter>
      <div className="flex w-full flex-col gap-2">
        {item.song ? (
          <div className="grid auto-cols-fr grid-flow-col gap-2">
            {songsEnabled ? (
              <Link
                to="/songs/$songId"
                params={{ songId: item.song.id }}
                search={{
                  arrangement: item.arrangement?.id,
                  key: item.key?.id,
                }}
                className={buttonVariants({
                  variant: "outline",
                  className: "h-11 w-full",
                })}
                aria-label="Open song"
              >
                <Music />
                Open
              </Link>
            ) : null}
            {canEdit ? (
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full"
                aria-label="Swap song"
                onClick={() => {
                  onSwapSong(item.id);
                }}
              >
                <ArrowLeftRight />
                Swap
              </Button>
            ) : null}
            {canEdit ? (
              <MoveSong
                item={item}
                {...move}
                trigger={
                  <ResponsivePopoverTrigger
                    render={
                      <Button
                        type="button"
                        variant="outline"
                        className="h-11 w-full"
                        aria-label="Move to another day"
                      />
                    }
                  >
                    <CalendarArrowUp />
                    Move
                  </ResponsivePopoverTrigger>
                }
              />
            ) : null}
          </div>
        ) : null}
        {item.song ? (
          <a
            href={planningCenterSongUrl(item.song.id)}
            target="_blank"
            rel="noreferrer"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "h-auto min-h-11 w-full whitespace-normal"
            )}
          >
            <ExternalLink />
            Open in Planning Center
          </a>
        ) : null}
        {canEdit ? (
          <RepeatItem
            shownIn="sheet"
            item={item}
            serviceTypeId={move.serviceTypeId}
            planId={move.planId}
            isSection={section !== null}
          />
        ) : null}
        {canEdit ? (
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full"
            onClick={() => {
              onDuplicate(item.id);
            }}
          >
            <CopyPlus />
            {section === null ? "Duplicate" : "Duplicate section"}
          </Button>
        ) : null}
        {canEdit ? (
          <Button
            type="button"
            variant="destructive"
            className="h-11 w-full"
            onClick={() => {
              onRemove(item.id);
            }}
          >
            <Trash2 />
            Remove
          </Button>
        ) : null}
        {canEdit && section !== null ? (
          <Button
            type="button"
            variant="destructive"
            className="h-11 w-full"
            onClick={section.handleRemove}
          >
            <Trash2 />
            Remove section
          </Button>
        ) : null}
      </div>
    </CardFooter>
  );
};

/** The song's saved arrangement and key, while what else it could use is unknown. */
const SavedSongFields = ({
  item,
  failure,
}: {
  item: PlanItem;
  failure: LoadFailure | null;
}) => (
  <div className="grid grid-cols-2 gap-3 max-[19rem]:grid-cols-1">
    <Field>
      <FieldLabel htmlFor={`pane-arrangement-${item.id}`}>
        Arrangement
      </FieldLabel>
      <NativeSelect
        id={`pane-arrangement-${item.id}`}
        className="w-full"
        disabled
      >
        <NativeSelectOption>
          {item.arrangement?.name ?? "None"}
        </NativeSelectOption>
      </NativeSelect>
    </Field>
    <Field>
      <FieldLabel htmlFor={`pane-key-${item.id}`}>Key</FieldLabel>
      <NativeSelect id={`pane-key-${item.id}`} className="w-full" disabled>
        <NativeSelectOption>
          {item.key === null ? "No key" : keyOptionLabelOf(item.key)}
        </NativeSelectOption>
      </NativeSelect>
    </Field>
    {failure === null ? null : (
      <div className="col-span-full -mt-1">
        <InlineRetry label="Couldn’t load other options." failure={failure} />
      </div>
    )}
  </div>
);

/** Arrangement and key as dropdowns, saved as soon as one is picked. */
const SongChoices = ({
  item,
  songOptions,
  serviceTypeId,
  previousSong,
  transition,
  onSave,
  onChangeKey,
}: Pick<
  PlanItemPaneProps,
  "item" | "serviceTypeId" | "previousSong" | "transition" | "onChangeKey"
> & {
  onSave: (input: PlanItemEdit) => void;
  songOptions: SongOptionSet;
}) => {
  const draft = synchronizeDraftWithSongOptions(buildDraft(item), songOptions);
  const { arrangements } = songOptions;
  const arrangementOf = (arrangementId: string) =>
    arrangements.find((arrangement) => arrangement.id === arrangementId);
  const selectedArrangement = arrangementOf(draft.arrangementId);
  const keyOptions = selectedArrangement?.keys ?? [];
  const startingKey = item.key?.startingKey ?? null;
  const keyChange =
    previousSong === null || startingKey === null
      ? null
      : describeKeyChange(previousSong.endKey, startingKey);
  // Tempo, and how the key meets the song before it.
  const hint = [
    tempoLabel(selectedArrangement),
    keyChange === null || previousSong === null
      ? ""
      : `from ${previousSong.endKey}, ${keyChange}`,
  ]
    .filter((part) => part !== "")
    .join(" · ");

  const saveArrangement = (arrangementId: string) => {
    const arrangement = arrangementOf(arrangementId);
    const keyId =
      arrangement === undefined
        ? ""
        : pickKeyId(arrangement, draft.keyId, songOptions.suggestedKeyId);
    onSave({
      item,
      draft: { ...draft, arrangementId, keyId },
      length: item.length,
      optimisticArrangement: optimisticArrangementOf(arrangement),
      optimisticKey: arrangement?.keys.find((key) => key.id === keyId) ?? null,
    });
  };

  return (
    <div className="grid grid-cols-2 gap-3 max-[19rem]:grid-cols-1">
      <Field>
        <FieldLabel htmlFor={`pane-arrangement-${item.id}`}>
          Arrangement
        </FieldLabel>
        <NativeSelect
          id={`pane-arrangement-${item.id}`}
          className="w-full"
          value={draft.arrangementId || NONE_VALUE}
          onChange={(event) => {
            saveArrangement(
              event.target.value === NONE_VALUE ? "" : event.target.value
            );
          }}
        >
          <NativeSelectOption value={NONE_VALUE}>None</NativeSelectOption>
          {arrangements.map((arrangement) => (
            <NativeSelectOption key={arrangement.id} value={arrangement.id}>
              {arrangement.name}
              {arrangement.archived ? " (archived)" : ""}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel htmlFor={`pane-key-${item.id}`}>
          Key
          {transition === null ? null : (
            // The icon button is taller than the label text; keep it from
            // pushing this select below the Arrangement one.
            <span className="-my-1.5 inline-flex pointer-coarse:-my-2.5">
              <KeyTransitionPopover
                transition={transition}
                edits={{
                  serviceTypeId,
                  songId: item.song?.id ?? null,
                  notes: item.description,
                  onChangeKey: (arrangement, key) => {
                    onChangeKey(item, arrangement, key);
                  },
                  onAddNote: (note) => {
                    onSave({
                      item,
                      draft: {
                        ...buildDraft(item),
                        description: appendNote(item.description, note),
                      },
                      length: item.length,
                      optimisticArrangement: item.arrangement,
                      optimisticKey: item.key,
                    });
                  },
                }}
              />
            </span>
          )}
        </FieldLabel>
        <NativeSelect
          id={`pane-key-${item.id}`}
          className="w-full"
          value={draft.keyId || NONE_VALUE}
          disabled={
            selectedArrangement === undefined || keyOptions.length === 0
          }
          onChange={(event) => {
            const key = keyOptions.find(
              (option) => option.id === event.target.value
            );
            if (selectedArrangement !== undefined && key !== undefined) {
              onChangeKey(item, selectedArrangement, key);
            }
          }}
        >
          <NativeSelectOption value={NONE_VALUE}>No key</NativeSelectOption>
          {keyOptions.map((key) => (
            <NativeSelectOption key={key.id} value={key.id}>
              {keyOptionLabelOf(key)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {hint === "" ? null : (
        <p className="text-muted-foreground col-span-full -mt-1 text-xs">
          {hint}
        </p>
      )}
      <ItemMissingSections item={item} className="col-span-full -mt-1" />
    </div>
  );
};

/** The song's arrangement and key: to pick from, or as saved when the choices didn't load. */
const SongFields = ({
  songOptions,
  isLoading,
  failure,
  ...choices
}: Omit<ComponentProps<typeof SongChoices>, "songOptions"> & {
  songOptions: SongOptionSet | undefined;
  isLoading: boolean;
  failure: LoadFailure | null;
}) => {
  if (songOptions !== undefined) {
    return <SongChoices songOptions={songOptions} {...choices} />;
  }
  return isLoading ? (
    <div className="grid grid-cols-2 gap-3 max-[19rem]:grid-cols-1">
      <Skeleton variant="control" className="h-9 w-full" />
      <Skeleton variant="control" className="h-9 w-full" />
    </div>
  ) : (
    <SavedSongFields item={choices.item} failure={failure} />
  );
};

/** Who leads the item: to pick, or for someone who can't edit the plan, to read. */
const Leader = ({
  item,
  teamPositionsQuery,
  canEdit,
  onSetLeader,
}: Pick<
  PlanItemPaneProps,
  "item" | "teamPositionsQuery" | "canEdit" | "onSetLeader"
>) => {
  const failure = loadFailureOf([teamPositionsQuery]);
  const { data: groups = null } = teamPositionsQuery;
  const canChoose = canEdit && item.itemType !== "header";
  if (canChoose && groups === null && failure === null) {
    return (
      <Field>
        <FieldLabel>Leader</FieldLabel>
        <Skeleton variant="control" className="h-9 w-full" />
      </Field>
    );
  }
  if (canChoose && groups !== null) {
    return (
      <ItemLeaderField
        item={item}
        groups={groups}
        onSet={(leader, leads) => {
          runQuietly(async () => {
            await onSetLeader({ itemId: item.id, leader, leads });
          });
        }}
      />
    );
  }
  const leaders = itemLeaders(item, groups);
  if ((item.leaders ?? []).length === 0) {
    return null;
  }
  if (failure !== null) {
    return <InlineRetry label="Couldn’t load who leads." failure={failure} />;
  }
  return leaders.length === 0 ? null : (
    <p className="flex gap-3 text-sm">
      <span className="text-muted-foreground">Leader</span>
      <ItemLeaders labeled leaders={leaders} />
    </p>
  );
};

/** What the item really takes, offered while the plan can still change. */
const UsualLength = ({
  item,
  serviceTypeId,
  onUse,
}: {
  item: PlanItem;
  serviceTypeId: string | null;
  onUse: (length: number) => void;
}) => {
  const usual = useUsualLength(item, serviceTypeId);
  if (usual === null || !isOffUsualLength(item.length, usual)) {
    return null;
  }
  return (
    <div className="col-span-full -mt-1 flex items-center gap-1 text-xs tabular-nums">
      <span className="text-muted-foreground">
        Usually runs {formatDuration(usual)}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        aria-label={`Use ${formatDuration(usual) ?? ""} as the length`}
        onClick={() => {
          onUse(usual);
        }}
      >
        Use
      </Button>
    </div>
  );
};

/** Length and when it runs, for songs and items. */
const TimingFields = ({
  item,
  serviceTypeId,
  persist,
}: {
  item: PlanItem;
  serviceTypeId: string | null;
  persist: (patch: Partial<DraftState>, length?: number | null) => void;
}) => {
  const [lengthError, setLengthError] = useState<string | null>(null);
  const lengthField = useSavedField<HTMLInputElement>(
    buildDraft(item).lengthText,
    (text) => {
      const parsed = parseLengthText(text);
      setLengthError(parsed.error);
      if (parsed.error === null) {
        persist({}, parsed.length);
      }
    }
  );
  const ran = ranLabel(item);
  return (
    <div className="grid grid-cols-2 gap-3 max-[19rem]:grid-cols-1">
      <Field data-invalid={lengthError === null ? undefined : true}>
        <FieldLabel htmlFor={`pane-length-${item.id}`}>Length</FieldLabel>
        <Input
          id={`pane-length-${item.id}`}
          placeholder="m:ss"
          // Minutes and seconds need a colon, which the digits-only keypad lacks.
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={lengthError === null ? undefined : true}
          key={lengthField.key}
          {...lengthField.props}
        />
        {lengthError === null ? null : <FieldError>{lengthError}</FieldError>}
      </Field>
      <Field>
        <FieldLabel htmlFor={`pane-position-${item.id}`}>When</FieldLabel>
        <NativeSelect
          id={`pane-position-${item.id}`}
          className="w-full"
          value={item.servicePosition}
          onChange={(event) => {
            persist({ servicePosition: event.target.value });
          }}
        >
          <NativeSelectOption value="pre">Before</NativeSelectOption>
          <NativeSelectOption value="during">During</NativeSelectOption>
          <NativeSelectOption value="post">After</NativeSelectOption>
        </NativeSelect>
      </Field>
      {ran === null ? (
        <UsualLength
          item={item}
          serviceTypeId={serviceTypeId}
          onUse={(length) => {
            setLengthError(null);
            persist({}, length);
          }}
        />
      ) : (
        <p className="text-muted-foreground col-span-full -mt-1 text-xs tabular-nums">
          Ran {ran}
        </p>
      )}
    </div>
  );
};

/** Where else the song was sung; closed until asked for, so it costs nothing until then. */
const HistorySection = ({
  songId,
  serviceTypeId,
  planId,
  planDate,
}: {
  songId: string;
  serviceTypeId: string | null;
  planId: string | null;
  planDate: Date;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-3 self-start pointer-coarse:ml-0"
          />
        }
      >
        <ChevronRight
          className={cn("size-4", open && "rotate-90")}
          aria-hidden
        />
        History
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="pt-2">
          <SongHistory
            songId={songId}
            serviceTypeId={serviceTypeId}
            planId={planId}
            planDate={planDate}
            previewRows={HISTORY_PREVIEW_ROWS}
          />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
};

/** Everything about the item that can be changed, each field saving as it is left. */
const EditFields = ({
  item,
  serviceTypeId,
  planId,
  planDate,
  previousSong,
  transition,
  onSave,
  refused,
  onSetNote,
  onSetOrder,
  onChangeKey,
  write,
  onSaveNotes: saveNotes,
}: Pick<
  PlanItemPaneProps,
  | "item"
  | "serviceTypeId"
  | "planId"
  | "planDate"
  | "previousSong"
  | "transition"
  | "onSave"
  | "refused"
  | "onSetNote"
  | "onSetOrder"
  | "onChangeKey"
> & {
  write: (patch: Partial<DraftState>, length?: number | null) => Promise<void>;
  onSaveNotes: (text: string) => void;
}) => {
  const songOptions = useSongOptions(item.song?.id ?? null, serviceTypeId);
  const refusedNotes = refused.textOf(item.id, "description", item.description);
  const notesField = useSavedField<HTMLTextAreaElement>(
    refusedNotes ?? item.description,
    saveNotes
  );
  return (
    <>
      {item.song ? (
        <SongFields
          item={item}
          songOptions={songOptions.data ?? undefined}
          isLoading={isWaiting(songOptions)}
          failure={loadFailureOf([songOptions])}
          serviceTypeId={serviceTypeId}
          previousSong={previousSong}
          transition={transition}
          onSave={(input) => {
            runQuietly(async () => {
              await onSave(input);
            });
          }}
          onChangeKey={onChangeKey}
        />
      ) : null}
      {item.arrangement === null ? null : (
        <SectionOrderField
          item={item}
          onSave={(order) => {
            runQuietly(async () => {
              await onSetOrder({ itemId: item.id, order });
            });
          }}
        />
      )}
      {item.itemType === "header" ? null : (
        <TimingFields
          item={item}
          serviceTypeId={serviceTypeId}
          persist={(patch, length) => {
            runQuietly(async () => {
              await write(patch, length);
            });
          }}
        />
      )}
      <Field data-invalid={refusedNotes === undefined ? undefined : true}>
        <FieldLabel htmlFor={`pane-notes-${item.id}`}>Notes</FieldLabel>
        <Textarea
          id={`pane-notes-${item.id}`}
          placeholder="How it starts, where it goes"
          className="min-h-20"
          key={notesField.key}
          {...notesField.props}
          aria-invalid={refusedNotes === undefined ? undefined : true}
        />
        <NotSaved text={refusedNotes} onRetry={saveNotes} />
      </Field>
      {serviceTypeId === null || planId === null ? null : (
        <TeamNoteFields
          item={item}
          serviceTypeId={serviceTypeId}
          planId={planId}
          planDate={planDate}
          refused={refused}
          onSetNote={onSetNote}
        />
      )}
    </>
  );
};

/**
 * The opened row's details, editable where they sit for someone who can edit the plan: the song's arrangement and key,
 * its length and when it runs, and notes. Its files are listed below, each opening in the
 * file dialog, and a song's history opens on request.
 */
export const PlanItemPane = ({
  item,
  serviceTypeId,
  planId,
  planDate,
  previousSong,
  transition,
  teamPositionsQuery,
  canEdit,
  focusTitle,
  onSave,
  refused,
  onSetNote,
  onSetOrder,
  onSetLeader,
  onChangeKey,
  onSwapSong,
  onMoveSong,
  onDuplicate,
  onRemove,
  section,
  onOpenFile,
  onClose,
  inSheet = false,
  className,
}: PlanItemPaneProps) => {
  const paneRef = useRef<HTMLDivElement>(null);

  useHotkey(
    "Escape",
    () => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      onClose();
    },
    { target: paneRef, ignoreInputs: false }
  );

  const write = async (patch: Partial<DraftState>, length?: number | null) => {
    await onSave({
      item,
      draft: { ...buildDraft(item), ...patch },
      length: length === undefined ? item.length : length,
      optimisticArrangement: item.arrangement,
      optimisticKey: item.key,
    });
  };
  const saveText = (field: "title" | "description", text: string) => {
    void refused.save(item.id, field, text, async () => {
      await write({ [field]: text });
    });
  };

  return (
    <Card
      ref={paneRef}
      size="sm"
      variant={inSheet ? "plain" : "default"}
      aria-label={`${item.title || "Item"} details`}
      className={cn("min-h-0", className)}
    >
      <PaneHeader
        item={item}
        canEdit={canEdit}
        focusTitle={focusTitle}
        refusedTitle={refused.textOf(item.id, "title", item.title)}
        onSaveTitle={(title) => {
          saveText("title", title);
        }}
        serviceTypeId={serviceTypeId}
        planId={planId}
        planDate={planDate}
        onSwapSong={onSwapSong}
        onMoveSong={onMoveSong}
        onDuplicate={onDuplicate}
        onRemove={onRemove}
        onClose={onClose}
        section={section}
        inSheet={inSheet}
      />
      <CardContent className="min-h-0 overflow-y-auto overscroll-contain">
        <div className="flex flex-col gap-4 pointer-coarse:pt-2">
          <Leader
            item={item}
            teamPositionsQuery={teamPositionsQuery}
            canEdit={canEdit}
            onSetLeader={onSetLeader}
          />
          {canEdit ? (
            <EditFields
              item={item}
              serviceTypeId={serviceTypeId}
              planId={planId}
              planDate={planDate}
              previousSong={previousSong}
              transition={transition}
              onSave={onSave}
              refused={refused}
              onSetNote={onSetNote}
              onSetOrder={onSetOrder}
              onChangeKey={onChangeKey}
              write={write}
              onSaveNotes={(text) => {
                saveText("description", text);
              }}
            />
          ) : (
            <PlanItemFacts item={item} />
          )}
          {serviceTypeId === null ||
          planId === null ||
          item.itemType === "header" ? null : (
            <PlanItemFiles
              serviceTypeId={serviceTypeId}
              planId={planId}
              item={item}
              onOpen={onOpenFile}
            />
          )}
          {item.song ? (
            <>
              <Separator />
              <HistorySection
                songId={item.song.id}
                serviceTypeId={serviceTypeId}
                planId={planId}
                planDate={planDate}
              />
            </>
          ) : null}
          {canEdit && section !== null && !inSheet ? (
            <Button
              type="button"
              variant="ghost-destructive"
              className="self-start"
              onClick={section.handleRemove}
            >
              <Trash2 />
              Remove section
            </Button>
          ) : null}
        </div>
      </CardContent>
      {inSheet ? (
        <SheetActions
          item={item}
          canEdit={canEdit}
          serviceTypeId={serviceTypeId}
          planId={planId}
          planDate={planDate}
          onSwapSong={onSwapSong}
          onMoveSong={onMoveSong}
          onDuplicate={onDuplicate}
          onRemove={onRemove}
          section={section}
        />
      ) : null}
    </Card>
  );
};
