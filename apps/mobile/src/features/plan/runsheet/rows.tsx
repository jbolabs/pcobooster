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
import {
  notesFor,
  ranLength,
} from "@pcobooster/planning-center-models/plan-item-cues";
import type { KeyTransition } from "@pcobooster/planning-center-models/plan-set-insights";
import type {
  ArrangementOption,
  KeyOption,
  PlanItem,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";
import { Linking } from "react-native";

import { CARD_HEADER_TINT } from "../../../components/card-header";
import {
  resolvedTokenColor,
  tintedTokenColor,
  useColorVariant,
} from "../../../design/colors";
import { useToasts } from "../../../lib/toasts";
import { NativeLabel } from "../native-label";
import {
  isCurrentKey,
  itemTitle,
  keyedArrangements,
  lengthLabel,
  recentLabel,
  rowFacts,
  songUrl,
} from "./formatting";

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

const RowContent = (props: RowProps) => {
  const { item, actions, canEdit, options, recent } = props;
  const variant = useColorVariant();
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
            {itemTitle(item)}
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
  const facts = rowFacts(item, options, recent !== null);
  const ran = ranLength(item);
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
      <VStack
        alignment="leading"
        modifiers={[frame({ width: 46, alignment: "leading" })]}
      >
        <NativeLabel font="meta" color="inkSecondary" tabular>
          {lengthLabel(item.length)}
        </NativeLabel>
        {item.servicePosition === "during" ? null : (
          <NativeLabel font="caption2" color="inkSecondary">
            {item.servicePosition === "pre" ? "before" : "after"}
          </NativeLabel>
        )}
        {ran === null ? null : (
          <NativeLabel font="caption2" color="inkSecondary" tabular>
            {`ran ${lengthLabel(ran)}`}
          </NativeLabel>
        )}
      </VStack>
      <VStack
        alignment="leading"
        spacing={3}
        modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
      >
        <HStack spacing={4}>
          <NativeLabel>{itemTitle(item)}</NativeLabel>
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
        {facts === "" && recent === null ? null : (
          <HStack spacing={8}>
            {facts === "" ? null : (
              <NativeLabel font="meta" color="inkSecondary">
                {facts}
              </NativeLabel>
            )}
            {recent === null ? null : (
              <NativeLabel font="meta" color="statusPendingText">
                ◷ {recentLabel(recent)}
              </NativeLabel>
            )}
          </HStack>
        )}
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
          label="Chord Chart"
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
            label="Replace Song"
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
            label="Add Below"
            systemImage="text.line.first.and.arrowtriangle.forward"
          >
            <InsertMenu actions={actions} afterItemId={item.id} />
          </Menu>
          <Section>
            {index === 0 ? null : (
              <Button
                label="Move Up"
                systemImage="arrow.up"
                onPress={() => {
                  actions.move(item, -1);
                }}
              />
            )}
            {index === count - 1 ? null : (
              <Button
                label="Move Down"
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
                  toasts.showError("Couldn't open Planning Center.");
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
            <NativeLabel font="pageTitle">{itemTitle(props.item)}</NativeLabel>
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
              label="Add Song Below"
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
