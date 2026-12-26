import { filesInOtherKeys } from "@pcobooster/client/song-files";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery } from "../../../app-shell/visible-queries";
import { CardHeader } from "../../../components/card-header";
import { EmptyState } from "../../../components/empty-state";
import { Glyph } from "../../../components/glyph";
import { PillButton } from "../../../components/pill-button";
import { SurfaceCard } from "../../../components/surface-card";
import { AppText } from "../../../design/app-text";
import { colors } from "../../../design/colors";
import { ReadStatus } from "../read-status";
import { planReads } from "../reads";
import type { PlanIds } from "../reads";
import { groupPlanFiles, planFileDetail, planFileLook } from "./model";
import { PlanFilePreview } from "./preview";
import { usePlanFiles } from "./use-plan-files";
import { useVoiceParts } from "./use-voice-parts";

export const PlanFiles = ({ ids }: { ids: PlanIds }) => {
  const context = useProductClient();
  const query = usePlanFiles(ids);
  const { hasNextPage, isFetchingNextPage } = query;
  const items = useVisibleQuery(planReads.items(context, ids));
  const [selected, setSelected] = useState<PlanFile | null>(null);
  const files = query.data?.pages.flatMap((page) => page.files) ?? [];
  const { ownPart } = useVoiceParts(ids.planId, files);
  const groups = groupPlanFiles(files, items.data ?? [], ownPart);
  const otherKeys = filesInOtherKeys(files, items.data ?? []);
  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => {
              void query.refetch();
            }}
          />
        }
        testID="plan-files"
      >
        {query.data === undefined ? (
          <ReadStatus
            error={query.error}
            retry={() => {
              void query.refetch();
            }}
          />
        ) : null}
        {items.isError ? (
          <ReadStatus
            error={items.error}
            retry={() => {
              void items.refetch();
            }}
          />
        ) : null}
        {groups.map((group) => (
          <SurfaceCard key={group.id} padding="none">
            <CardHeader
              summary={String(group.files.length)}
              title={group.title}
            />
            {group.files.map((file, index) => (
              <Pressable
                key={file.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${file.name}, ${planFileDetail(file, otherKeys)}`}
                testID={`plan-file-${file.id}`}
                onPress={() => {
                  setSelected(file);
                }}
                style={({ pressed }) => ({
                  minHeight: 56,
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                  gap: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                  borderTopColor: colors.hairlineSubtle,
                  backgroundColor: pressed
                    ? colors.surfaceHighlight
                    : undefined,
                })}
              >
                <Glyph
                  symbol={planFileLook(file).symbol}
                  size={22}
                  color={colors.inkSecondary}
                />
                <View style={{ flex: 1, gap: 3 }}>
                  <AppText font="rowTitle" numberOfLines={2}>
                    {file.name}
                  </AppText>
                  <AppText font="meta" color={colors.inkSecondary}>
                    {planFileDetail(file, otherKeys)}
                  </AppText>
                </View>
                <Glyph
                  symbol="chevronRight"
                  size={12}
                  color={colors.inkTertiary}
                />
              </Pressable>
            ))}
          </SurfaceCard>
        ))}
        {query.isSuccess && !hasNextPage && files.length === 0 ? (
          <EmptyState
            artwork="plan"
            title="No files yet"
            description="Files attached to this plan, its items, and its songs appear here."
          />
        ) : null}
        {query.data !== undefined && query.isError ? (
          <View style={{ gap: 8 }}>
            <AppText font="rowDetail" color={colors.inkSecondary}>
              Some files could not load. The list may be incomplete.
            </AppText>
            <PillButton
              title="Retry"
              kind="secondary"
              onPress={() => {
                void (hasNextPage ? query.fetchNextPage() : query.refetch());
              }}
            />
          </View>
        ) : null}
        {isFetchingNextPage ? (
          <AppText font="meta" color={colors.inkSecondary}>
            Loading more files…
          </AppText>
        ) : null}
      </ScrollView>
      {selected === null ? null : (
        <PlanFilePreview
          ids={ids}
          file={selected}
          onClose={() => {
            setSelected(null);
          }}
        />
      )}
    </>
  );
};
