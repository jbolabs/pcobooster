import {
  Button,
  ContextMenu,
  HStack,
  Image,
  Menu,
  Section,
  SwipeActions,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  frame,
  font as swiftFont,
  foregroundStyle,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  listRowSeparatorTint,
  moveDisabled,
  onAppear,
  onTapGesture,
  padding,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { notesFor } from "@pcobooster/planning-center-models/plan-item-cues";
import { planItemTitle } from "@pcobooster/planning-center-models/plan-item-labels";
import type { KeyTransition } from "@pcobooster/planning-center-models/plan-set-insights";
import { removedSongsNote } from "@pcobooster/planning-center-models/seen-songs";
import type { RemovedSong } from "@pcobooster/planning-center-models/seen-songs";
import { newToEverySongLabel } from "@pcobooster/planning-center-models/song-newcomers";
import type {
  Musician,
  SongNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import type {
  ArrangementOption,
  KeyOption,
  PlanItem,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";
import { useState } from "react";
import { Linking, useWindowDimensions } from "react-native";

import { CARD_HEADER_TINT } from "../../../components/card-header";
import {
  resolvedTokenColor,
  tintedTokenColor,
  useColorVariant,
} from "../../../design/colors";
import { useIsAccessibilitySize } from "../../../design/use-accessibility-size";
import { useToasts } from "../../../lib/toasts";
import { NativeLabel } from "../native-label";
import {
  isCurrentKey,
  keyedArrangements,
  lengthLabel,
  recentLabel,
  rowFacts,
  songUrl,
  timeFacts,
} from "./formatting";

/** Fits "32:00" at the standard text size; larger text widens it. */
const TIME_COLUMN_WIDTH = 46;

const destructiveButton = { role: "destructive" } as const;

export interface RowActions {
  open: (item: PlanItem) => void;
  remove: (item: PlanItem) => void;
  insert: (kind: "song" | "header" | "item", afterItemId?: string) => void;
  replace: (item: PlanItem) => void;
  move: (item: PlanItem, offset: -1 | 1) => void;
  length: (item: PlanItem, length: number | null) => void;
  key: (item: PlanItem, arrangement: ArrangementOption, key: KeyOption) => void;
  transition: (item: PlanItem, transition: KeyTransition) => void;
  /** Opens a song's chord chart; null while charts are off. */
  chart: ((item: PlanItem) => void) | null;
  /** Loads a song's arrangements on clear intent (its long-press preview). */
  prefetch: (item: PlanItem) => void;
}
interface RowProps {
  item: PlanItem;
  canEdit: boolean;
  canMove: boolean;
  nextIsHeader: boolean;
  index: number;
  count: number;
  sectionLength: number | null;
  sectionEnd: string;
  recent: number | null;
  /** No service sang it in the past year. */
  isNew: boolean;
  /** Who of its players is new to it. */
  newcomers: SongNewcomers | undefined;
  /** "Now in A, was G", when someone else changed the song since the reader last looked. */
  change: string | null;
  options?: SongOptionSet;
  transition?: KeyTransition;
  actions: RowActions;
}

const insertKinds = [
  { kind: "song", label: "Song", symbol: "music.note" },
  { kind: "header", label: "Header", symbol: "textformat" },
  { kind: "item", label: "Item", symbol: "text.alignleft" },
] as const;

const InsertMenu = ({
  actions,
  afterItemId,
}: {
  actions: RowActions;
  afterItemId: string;
}) =>
  insertKinds.map(({ kind, label, symbol }) => (
    <Button
      key={kind}
      label={label}
      systemImage={symbol}
      onPress={() => {
        actions.insert(kind, afterItemId);
      }}
    />
  ));

const hint = (text: string, color: "inkSecondary" | "statusPendingText") => (
  <NativeLabel key={text} font="meta" color={color} lines={1} tabular>
    {text}
  </NativeLabel>
);

/**
 * "3w ago" for a song sung shortly before this plan, or "New"; and "New to 4 of 11", which opening
 * the song explains.
 */
const hintsOf = ({
  recent,
  isNew,
  newcomers,
}: Pick<RowProps, "recent" | "isNew" | "newcomers">) => [
  ...(recent === null
    ? []
    : [hint(`◷ ${recentLabel(recent)}`, "statusPendingText")]),
  ...(recent === null && isNew ? [hint("New", "inkSecondary")] : []),
  ...(newcomers === undefined
    ? []
    : [
        hint(
          `New to ${newcomers.people.length} of ${newcomers.total}`,
          "inkSecondary"
        ),
      ]),
];

/** What someone else changed on the plan since the reader last looked. */
const ChangeNote = ({ note }: { note: string | null }) =>
  note === null ? null : (
    <NativeLabel font="meta" color="statusPendingText">
      {note}
    </NativeLabel>
  );

const RowContent = (props: RowProps) => {
  const { item, actions, canEdit, options } = props;
  const variant = useColorVariant();
  const { fontScale } = useWindowDimensions();
  const largeText = useIsAccessibilitySize();
  if (item.itemType === "header") {
    return (
      <HStack
        spacing={8}
        modifiers={[
          onTapGesture(() => {
            actions.open(item);
          }),
        ]}
      >
        <VStack
          modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
        >
          <NativeLabel font="subheadline" weight="semibold">
            {planItemTitle(item)}
          </NativeLabel>
        </VStack>
        {props.sectionLength === null ? null : (
          <NativeLabel font="meta" color="inkSecondary" tabular>
            {lengthLabel(props.sectionLength)}
          </NativeLabel>
        )}
        {canEdit ? (
          <Menu
            label={
              <Image
                systemName="plus"
                modifiers={[
                  frame({ width: 24, height: 28 }),
                  swiftFont({ textStyle: "subheadline", weight: "semibold" }),
                  foregroundStyle(resolvedTokenColor("inkSecondary", variant)),
                ]}
              />
            }
            modifiers={[accessibilityIdentifier(`run-sheet-insert-${item.id}`)]}
          >
            <InsertMenu actions={actions} afterItemId={props.sectionEnd} />
          </Menu>
        ) : null}
      </HStack>
    );
  }
  const hints = hintsOf(props);
  const hasHint = hints.length > 0;
  const facts = rowFacts(item, options, hasHint);
  const [length, ...lengthNotes] = timeFacts(item);
  const factsLine =
    facts === "" ? null : (
      // Beside a hint it stays on its line, so a hint that arrives late moves nothing.
      <NativeLabel
        font="meta"
        color="inkSecondary"
        lines={hasHint && !largeText ? 1 : undefined}
      >
        {facts}
      </NativeLabel>
    );
  return (
    <HStack
      alignment="firstTextBaseline"
      spacing={12}
      modifiers={[
        padding({ vertical: 6 }),
        onTapGesture(() => {
          actions.open(item);
        }),
        accessibilityIdentifier(`run-sheet-row-${item.id}`),
      ]}
    >
      {largeText ? null : (
        <VStack
          alignment="leading"
          modifiers={[
            frame({
              width: TIME_COLUMN_WIDTH * Math.max(1, fontScale),
              alignment: "leading",
            }),
          ]}
        >
          <NativeLabel font="meta" color="inkSecondary" tabular>
            {length}
          </NativeLabel>
          {lengthNotes.map((note) => (
            <NativeLabel
              key={note}
              font="caption2"
              color="inkSecondary"
              tabular
            >
              {note}
            </NativeLabel>
          ))}
        </VStack>
      )}
      <VStack
        alignment="leading"
        spacing={3}
        modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
      >
        {largeText ? (
          // A column beside the title would leave it too narrow, so the time goes above.
          <NativeLabel font="meta" color="inkSecondary" tabular>
            {timeFacts(item).join(" · ")}
          </NativeLabel>
        ) : null}
        <HStack spacing={4}>
          <NativeLabel>{planItemTitle(item)}</NativeLabel>
          {item.itemType === "media" ? (
            <Image
              systemName="play.rectangle"
              modifiers={[
                swiftFont({ textStyle: "footnote" }),
                foregroundStyle(resolvedTokenColor("inkTertiary", variant)),
              ]}
            />
          ) : null}
        </HStack>
        {largeText ? (
          <>
            {factsLine}
            {hints}
          </>
        ) : null}
        {largeText || (factsLine === null && !hasHint) ? null : (
          <HStack spacing={8}>
            {factsLine}
            {hints}
          </HStack>
        )}
        <ChangeNote note={props.change} />
        {item.description === "" ? null : (
          <NativeLabel font="meta" color="inkSecondary" lines={2}>
            {item.description}
          </NativeLabel>
        )}
        {notesFor(item, null).map((note) => (
          <NativeLabel key={note.id} font="meta" color="inkSecondary" lines={2}>
            {`${note.category}: ${note.content}`}
          </NativeLabel>
        ))}
      </VStack>
      {item.song === null ? null : (
        <NativeLabel font="rowDetail" weight="medium">
          {item.key?.startingKey ?? item.key?.name ?? "No key"}
        </NativeLabel>
      )}
    </HStack>
  );
};

/** "Grace was removed", as the card's last row. Absent when none were since the last look. */
export const RemovedSongsRow = ({
  songs,
}: {
  songs: readonly RemovedSong[];
}) => {
  const variant = useColorVariant();
  const note = removedSongsNote(songs);
  return note === null ? null : (
    <VStack
      alignment="leading"
      modifiers={[
        frame({ maxWidth: Infinity, alignment: "leading" }),
        listRowBackground(resolvedTokenColor("surfaceCard", variant)),
        listRowInsets({ top: 12, leading: 16, bottom: 12, trailing: 16 }),
        listRowSeparator("hidden"),
        accessibilityIdentifier("run-sheet-removed"),
      ]}
    >
      <ChangeNote note={note} />
    </VStack>
  );
};

/** "1 person is new to every song", under the order; pressing it says who. */
export const NewToEverySongRow = ({
  people,
}: {
  people: readonly Musician[];
}) => {
  const variant = useColorVariant();
  const [expanded, setExpanded] = useState(false);
  return people.length === 0 ? null : (
    <VStack
      alignment="leading"
      spacing={4}
      modifiers={[
        frame({ maxWidth: Infinity, alignment: "leading" }),
        listRowBackground(resolvedTokenColor("surfaceCard", variant)),
        listRowInsets({ top: 12, leading: 16, bottom: 12, trailing: 16 }),
        listRowSeparator("hidden"),
        onTapGesture(() => {
          setExpanded(!expanded);
        }),
        accessibilityIdentifier("run-sheet-new-to-every-song"),
      ]}
    >
      <HStack spacing={6}>
        <NativeLabel font="meta" color="inkSecondary">
          {newToEverySongLabel(people.length)}
        </NativeLabel>
        <Image
          systemName={expanded ? "chevron.down" : "chevron.right"}
          modifiers={[
            swiftFont({ textStyle: "caption2", weight: "semibold" }),
            foregroundStyle(resolvedTokenColor("inkTertiary", variant)),
          ]}
        />
      </HStack>
      {expanded
        ? people.map(({ personId, name, positions }) => (
            <NativeLabel key={personId} font="rowDetail">
              {`${name}, ${positions.join(", ")}`}
            </NativeLabel>
          ))
        : null}
    </VStack>
  );
};

const RowMenu = ({
  item,
  actions,
  canEdit,
  index,
  count,
  options,
  transition,
}: RowProps) => {
  const toasts = useToasts();
  const keyed = keyedArrangements(options);
  return (
    <>
      <Button
        label={item.itemType === "header" ? "Rename" : "Details"}
        systemImage="info.circle"
        onPress={() => {
          actions.open(item);
        }}
      />
      {item.song === null || actions.chart === null ? null : (
        <Button
          label="Chord chart"
          systemImage="music.note.list"
          onPress={() => {
            actions.chart?.(item);
          }}
        />
      )}
      {transition === undefined ? null : (
        <Button
          label="Key transition"
          systemImage="key"
          onPress={() => {
            actions.transition(item, transition);
          }}
        />
      )}
      {canEdit && item.song !== null ? (
        <>
          {keyed.length === 0 ? null : (
            <Menu label="Key" systemImage="key">
              {keyed.map((arrangement) => (
                <Section key={arrangement.id} title={arrangement.name}>
                  {arrangement.keys.map((key) => (
                    <Button
                      key={key.id}
                      label={key.startingKey ?? key.name}
                      systemImage={
                        isCurrentKey(item, arrangement, key)
                          ? "checkmark"
                          : undefined
                      }
                      onPress={() => {
                        actions.key(item, arrangement, key);
                      }}
                    />
                  ))}
                </Section>
              ))}
            </Menu>
          )}
          <Button
            label="Replace song"
            systemImage="arrow.triangle.2.circlepath"
            onPress={() => {
              actions.replace(item);
            }}
          />
        </>
      ) : null}
      {canEdit ? (
        <>
          <Menu
            label="Add below"
            systemImage="text.line.first.and.arrowtriangle.forward"
          >
            <InsertMenu actions={actions} afterItemId={item.id} />
          </Menu>
          <Section>
            {index === 0 ? null : (
              <Button
                label="Move up"
                systemImage="arrow.up"
                onPress={() => {
                  actions.move(item, -1);
                }}
              />
            )}
            {index === count - 1 ? null : (
              <Button
                label="Move down"
                systemImage="arrow.down"
                onPress={() => {
                  actions.move(item, 1);
                }}
              />
            )}
          </Section>
        </>
      ) : null}
      {item.song === null ? null : (
        <Section>
          <Button
            label="Open in Planning Center"
            systemImage="arrow.up.right.square"
            onPress={() => {
              void (async () => {
                try {
                  await Linking.openURL(songUrl(item.song?.id ?? ""));
                } catch {
                  toasts.showError("Couldn’t open Planning Center.");
                }
              })();
            }}
          />
        </Section>
      )}
      {canEdit ? (
        <Section>
          <Button
            {...destructiveButton}
            label="Remove"
            systemImage="trash"
            onPress={() => {
              actions.remove(item);
            }}
          />
        </Section>
      ) : null}
    </>
  );
};

export const RunSheetRow = (props: RowProps) => {
  const variant = useColorVariant();
  const header = props.item.itemType === "header";
  const previewFacts = rowFacts(props.item, props.options, false);
  return (
    <SwipeActions
      modifiers={[
        listRowBackground(
          header
            ? tintedTokenColor(
                "surfaceMuted",
                "surfaceCard",
                variant,
                CARD_HEADER_TINT
              )
            : resolvedTokenColor("surfaceCard", variant)
        ),
        listRowInsets({
          top: header ? 4 : 8,
          leading: 16,
          bottom: header ? 4 : 8,
          // A header ends in a button whose symbol sits inside its tap area.
          trailing: header ? 12 : 16,
        }),
        listRowSeparator(header ? "hidden" : "visible", "top"),
        listRowSeparator(
          header || props.nextIsHeader || props.index === props.count - 1
            ? "hidden"
            : "visible",
          "bottom"
        ),
        listRowSeparatorTint(resolvedTokenColor("hairlineSubtle", variant)),
        moveDisabled(!props.canMove),
      ]}
    >
      <ContextMenu>
        <ContextMenu.Trigger>
          <RowContent {...props} />
        </ContextMenu.Trigger>
        <ContextMenu.Preview>
          <VStack
            alignment="leading"
            spacing={12}
            modifiers={[
              padding({ all: 20 }),
              frame({ width: 340, alignment: "leading" }),
              onAppear(() => {
                props.actions.prefetch(props.item);
              }),
            ]}
          >
            <NativeLabel font="pageTitle">
              {planItemTitle(props.item)}
            </NativeLabel>
            {previewFacts === "" ? null : (
              <NativeLabel color="inkSecondary">{previewFacts}</NativeLabel>
            )}
            {props.item.description === "" ? null : (
              <NativeLabel>{props.item.description}</NativeLabel>
            )}
          </VStack>
        </ContextMenu.Preview>
        <ContextMenu.Items>
          <RowMenu {...props} />
        </ContextMenu.Items>
      </ContextMenu>
      {props.canEdit ? (
        <>
          <SwipeActions.Actions edge="trailing" allowsFullSwipe>
            <Button
              {...destructiveButton}
              label="Remove"
              systemImage="trash"
              onPress={() => {
                props.actions.remove(props.item);
              }}
            />
          </SwipeActions.Actions>
          <SwipeActions.Actions edge="leading" allowsFullSwipe={false}>
            <Button
              label="Add song below"
              systemImage="music.note"
              modifiers={[tint(resolvedTokenColor("inkFill", variant))]}
              onPress={() => {
                props.actions.insert("song", props.item.id);
              }}
            />
          </SwipeActions.Actions>
        </>
      ) : null}
    </SwipeActions>
  );
};
