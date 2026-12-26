import { Host, List, Section } from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  background,
  environment,
  listSectionMargins,
  listSectionSpacing,
  listStyle,
  refreshable,
  scrollContentBackground,
} from "@expo/ui/swift-ui/modifiers";
import { buildRunSheet } from "@pcobooster/planning-center-models/plan-item-draft";
import { planItemTitle } from "@pcobooster/planning-center-models/plan-item-labels";
import { buildPlanInsights } from "@pcobooster/planning-center-models/plan-set-insights";
import {
  itemChangeNote,
  removedSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import type { SongOptionSet } from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { ScrollView, View } from "react-native";

import { refreshWhileOnline } from "../../../app-shell/connection";
import { useProductClient } from "../../../app-shell/queries";
import { LoadingOrOffline } from "../../../components/offline";
import { TapShield } from "../../../components/tap-shield";
import { UndoBar } from "../../../components/undo-bar";
import { AppText } from "../../../design/app-text";
import {
  colors,
  resolvedTokenColor,
  useColorVariant,
} from "../../../design/colors";
import { playHaptic } from "../../../design/haptics";
import { useSavedSet } from "../../practice/use-saved-set";
import { NativeLabel } from "../native-label";
import { isPlaceholderId } from "../placeholder-ids";
import type { PlanToolbar } from "../plan-toolbar";
import { ReadStatus } from "../read-status";
import type { PlanIds } from "../reads";
import { useSongNewcomers } from "../use-song-newcomers";
import { sectionEnd } from "./formatting";
import { ItemEditor } from "./item-editor";
import { songReads } from "./reads";
import { NewToEverySongRow, RemovedSongsRow, RunSheetRow } from "./rows";
import { SongPalette } from "./song-palette";
import { RunSheetEmptyCard, RunSheetSkeleton } from "./states";
import { SummaryRow } from "./summary-row";
import { RunSheetToolbar } from "./toolbar";
import { TransitionSheet } from "./transition-sheet";
import { useEarlierPlays } from "./use-earlier-plays";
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

export const PlanRunSheet = ({
  ids,
  toolbar,
}: {
  ids: PlanIds;
  /** Null while another tab covers the order, whose header shows instead. */
  toolbar: Parameters<typeof PlanToolbar>[0] | null;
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
    seen,
    insert,
    actions,
    save,
  } = useRunSheet(ids, toolbar !== null);
  const savedSet = useSavedSet(ids, items);
  const planDate = plan.data?.sortDate ?? null;
  const newcomers = useSongNewcomers(ids, plan.data, items);
  const earlierPlays = useEarlierPlays(items, planDate, access.canEdit);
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
  const insights = buildPlanInsights(items, planDate, earlierPlays);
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
            listSectionSpacing(0),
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
            modifiers={[listSectionMargins({ edges: "top", length: 8 })]}
          >
            <SummaryRow
              items={items}
              ids={ids}
              plan={plan.data}
              savedSet={savedSet}
            />
          </Section>
          <Section
            modifiers={[listSectionMargins({ edges: "top", length: 8 })]}
          >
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
                  change={itemChangeNote(item, seen)}
                  isNew={insights.newSongs.has(item.id)}
                  newcomers={newcomers.bySong.get(item.id)}
                  transition={insights.transitions.get(item.id)}
                  actions={actions}
                />
              )}
            </List.ForEach>
            <RemovedSongsRow songs={removedSongs(seen)} />
            <NewToEverySongRow people={newcomers.toEverySong} />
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
        <UndoBar
          key={lastRemoval.id}
          message={`Removed ${planItemTitle(lastRemoval)}`}
          testID="run-sheet-undo"
          onUndo={() => {
            removals.undo(lastRemoval.id);
          }}
        />
      )}
      {selection === undefined ? null : (
        <ItemEditor
          key={selection.id}
          item={selection}
          newcomers={newcomers.bySong.get(selection.id)}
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
