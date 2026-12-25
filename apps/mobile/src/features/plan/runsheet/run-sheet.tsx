import { HStack, Host, List, Section, Spacer } from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  background,
  environment,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  listSectionMargins,
  listStyle,
  refreshable,
  scrollContentBackground,
} from "@expo/ui/swift-ui/modifiers";
import { buildRunSheet } from "@pcobooster/planning-center-models/plan-item-draft";
import { summarizeOrder } from "@pcobooster/planning-center-models/plan-overview";
import { buildPlanInsights } from "@pcobooster/planning-center-models/plan-set-insights";
import type {
  PlanItem,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { ScrollView, View } from "react-native";

import { refreshWhileOnline } from "../../../app-shell/connection";
import { useProductClient } from "../../../app-shell/queries";
import { CARD_HEADER_TINT } from "../../../components/card-header";
import { LoadingOrOffline } from "../../../components/offline";
import { PillButton } from "../../../components/pill-button";
import { TapShield } from "../../../components/tap-shield";
import { AppText } from "../../../design/app-text";
import {
  colors,
  resolvedTokenColor,
  tintedTokenColor,
  useColorVariant,
} from "../../../design/colors";
import { playHaptic } from "../../../design/haptics";
import { offlineLabel } from "../../practice/offline-label";
import { useSavedSet } from "../../practice/use-saved-set";
import type { SavedSetControls } from "../../practice/use-saved-set";
import { NativeLabel } from "../native-label";
import { isPlaceholderId } from "../placeholder-ids";
import type { PlanToolbar } from "../plan-toolbar";
import { ReadStatus } from "../read-status";
import type { PlanIds } from "../reads";
import {
  itemTitle,
  lengthLabel,
  sectionEnd,
  summaryCounts,
} from "./formatting";
import { ItemEditor } from "./item-editor";
import { songReads } from "./reads";
import { RunSheetRow } from "./rows";
import { SongPalette } from "./song-palette";
import { RunSheetEmptyCard, RunSheetSkeleton } from "./states";
import { RunSheetToolbar } from "./toolbar";
import { TransitionSheet } from "./transition-sheet";
import { useRunSheet } from "./use-run-sheet";

const CachedRow = ({
  ids,
  item,
  ...props
}: Omit<Parameters<typeof RunSheetRow>[0], "options"> & {
  ids: PlanIds;
}) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const key = songReads.options(
    context,
    ids.serviceTypeId,
    item.song?.id ?? ""
  ).queryKey;
  const options = useSyncExternalStore(
    (changed) => cache.getQueryCache().subscribe(changed),
    () => cache.getQueryData<SongOptionSet>(key)
  );
  return <RunSheetRow {...props} item={item} options={options} />;
};

/** What the order holds and how long it runs, as the card's first row. */
const SummaryRow = ({
  items,
  savedSet,
}: {
  items: readonly PlanItem[];
  savedSet: SavedSetControls | null;
}) => {
  const variant = useColorVariant();
  const order = summarizeOrder(items);
  return (
    <HStack
      modifiers={[
        listRowInsets({ top: 8, leading: 16, trailing: 16, bottom: 8 }),
        listRowSeparator("hidden"),
        listRowBackground(
          // Only one tinted row at a time: a section header below brings its own tint.
          items[0]?.itemType === "header"
            ? resolvedTokenColor("surfaceCard", variant)
            : tintedTokenColor(
                "surfaceMuted",
                "surfaceCard",
                variant,
                CARD_HEADER_TINT
              )
        ),
      ]}
    >
      <NativeLabel font="subheadline" weight="semibold">
        {[
          summaryCounts(order.songs.length, order.itemCount),
          ...offlineLabel(savedSet),
        ].join(" · ")}
      </NativeLabel>
      <Spacer />
      <NativeLabel font="subheadline" color="inkSecondary" tabular>
        {lengthLabel(order.serviceLength)}
      </NativeLabel>
    </HStack>
  );
};

export const PlanRunSheet = ({
  ids,
  toolbar,
}: {
  ids: PlanIds;
  toolbar: Parameters<typeof PlanToolbar>[0];
}) => {
  const variant = useColorVariant();
  const {
    query,
    plan,
    writer,
    access,
    selected,
    setSelected,
    palette,
    setPalette,
    transition,
    setTransition,
    reordering,
    setReordering,
    creating,
    removed,
    removePresses,
    removals,
    items,
    insert,
    actions,
    save,
  } = useRunSheet(ids);
  const savedSet = useSavedSet(ids, items);
  if (query.data === undefined) {
    return query.error === null ? (
      <LoadingOrOffline>
        <RunSheetSkeleton />
      </LoadingOrOffline>
    ) : (
      <View style={{ padding: 16 }}>
        <ReadStatus
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        />
      </View>
    );
  }
  const sheet = buildRunSheet(items);
  const insights = buildPlanInsights(items, plan.data?.sortDate ?? null);
  const selection = items.find((item) => item.id === selected);
  const lastRemoval = removed.at(-1);
  return (
    <View style={{ flex: 1 }}>
      <RunSheetToolbar
        toolbar={toolbar}
        canReorder={access.canEdit && items.length > 1}
        canAdd={access.canEdit && !reordering && !creating}
        onAdd={insert}
        savedSet={savedSet}
        reordering={reordering}
        onReorder={() => {
          setReordering(!reordering);
        }}
      />
      <Host style={{ flex: 1 }}>
        <List
          modifiers={[
            listStyle("insetGrouped"),
            scrollContentBackground("hidden"),
            background(resolvedTokenColor("surfaceCanvas", variant)),
            environment("editMode", reordering ? "active" : "inactive"),
            accessibilityIdentifier("run-sheet-list"),
            refreshable(async () => {
              await refreshWhileOnline(query.refetch);
            }),
          ]}
        >
          {access.notice === null ? null : (
            <NativeLabel font="meta">{access.notice}</NativeLabel>
          )}
          <Section
            modifiers={[listSectionMargins({ edges: "top", length: 16 })]}
          >
            <SummaryRow items={items} savedSet={savedSet} />
            <List.ForEach
              data={items}
              keyExtractor={(item) => item.id}
              // Every row renders, as before recycling: rows hold their own swipe and menu state.
              recycling={false}
              onMove={
                access.canEdit
                  ? (indices, destination) => {
                      const [index] = indices;
                      const item = items[index];
                      const target =
                        items[
                          Math.max(
                            0,
                            destination > index ? destination - 1 : destination
                          )
                        ];
                      if (item !== undefined && target !== undefined) {
                        removals.flush();
                        playHaptic("tap");
                        void writer.dropItem(item.id, target.id);
                      }
                    }
                  : undefined
              }
            >
              {({ item, index }) => (
                <CachedRow
                  ids={ids}
                  item={item}
                  index={index}
                  count={items.length}
                  canEdit={
                    access.canEdit && !reordering && !isPlaceholderId(item.id)
                  }
                  canMove={access.canEdit && !isPlaceholderId(item.id)}
                  nextIsHeader={items[index + 1]?.itemType === "header"}
                  sectionEnd={sectionEnd(items, item.id)}
                  sectionLength={sheet.get(item.id)?.sectionLength ?? null}
                  recent={insights.recentPlays.get(item.id) ?? null}
                  transition={insights.transitions.get(item.id)}
                  actions={actions}
                />
              )}
            </List.ForEach>
          </Section>
        </List>
      </Host>
      {items.length === 0 && removed.length === 0 ? (
        <ScrollView
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: colors.surfaceCanvas,
          }}
          contentContainerStyle={{ padding: 16, gap: 16 }}
        >
          {access.notice === null ? null : (
            <AppText font="meta" color={colors.inkSecondary}>
              {access.notice}
            </AppText>
          )}
          <RunSheetEmptyCard
            canEdit={access.canEdit}
            onAdd={(kind) => {
              insert(kind);
            }}
          />
        </ScrollView>
      ) : null}
      {removePresses === 0 ? null : <TapShield key={removePresses} />}
      {lastRemoval === undefined ? null : (
        <View
          style={{ position: "absolute", bottom: 110, left: 16, right: 16 }}
        >
          <PillButton
            title={`Removed ${itemTitle(lastRemoval)}. Undo`}
            kind="secondary"
            wide
            testID="run-sheet-undo"
            onPress={() => {
              removals.undo(lastRemoval.id);
            }}
          />
        </View>
      )}
      {selection === undefined ? null : (
        <ItemEditor
          key={selection.id}
          item={selection}
          ids={ids}
          writer={writer}
          canEdit={access.canEdit}
          onClose={() => {
            setSelected(null);
          }}
          onRemove={() => {
            actions.remove(selection);
          }}
          onReplace={() => {
            actions.replace(selection);
          }}
        />
      )}
      {palette === null ? null : (
        <SongPalette
          ids={ids}
          writer={writer}
          {...palette}
          onReplaced={(id) => {
            const old = items.find((item) => item.id === id);
            if (old !== undefined) {
              removals.request(old);
            }
          }}
          onClose={() => {
            setPalette(null);
          }}
        />
      )}
      {transition === null ? null : (
        <TransitionSheet
          serviceTypeId={ids.serviceTypeId}
          item={
            items.find((item) => item.id === transition.item.id) ??
            transition.item
          }
          transition={transition.value}
          onKey={(arrangement, key) => {
            actions.key(transition.item, arrangement, key);
            setTransition(null);
          }}
          canEdit={access.canEdit}
          onClose={() => {
            setTransition(null);
          }}
          onNote={(note) => {
            const item =
              items.find((value) => value.id === transition.item.id) ??
              transition.item;
            save(item, {
              description:
                item.description === "" ? note : `${item.description}\n${note}`,
            });
          }}
        />
      )}
    </View>
  );
};
