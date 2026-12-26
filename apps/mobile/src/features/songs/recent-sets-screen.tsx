import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { DatedPlan } from "@pcobooster/planning-center-models/recent-sets";
import { Stack } from "expo-router";
import {
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  View,
} from "react-native";

import { accountHeaderItem } from "../../app-shell/account-button";
import { usePullToRefresh } from "../../app-shell/connection";
import { failureMessage } from "../../app-shell/queries";
import { EmptyState } from "../../components/empty-state";
import { PillButton } from "../../components/pill-button";
import { SectionHeader } from "../../components/section-header";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { ReadStatus } from "../plan/read-status";
import { serviceTypeMenu } from "./service-type-menu";
import { SetCard } from "./set-card";
import { SongsSwitch } from "./songs-switch";
import { useRecentSets } from "./use-recent-sets";
import type { RecentSetsModel } from "./use-recent-sets";

const styles = StyleSheet.create({
  content: { paddingBottom: Spacing.xxxl },
  empty: { flexGrow: 1 },
  placeholder: { flexGrow: 1, justifyContent: "center" },
  footer: { alignItems: "center", gap: Spacing.md, padding: Spacing.lg },
  header: {
    paddingBottom: Spacing.sm,
    paddingHorizontal: Spacing.xxxl,
    paddingTop: Spacing.lg,
  },
  status: { padding: Spacing.xxxl },
});

const EarlierSets = ({ model }: { model: RecentSetsModel }) => {
  // The day counts back with every press, so an empty month still shows something happened.
  const earliest = formatCalendarDateLabel(
    new Date(`${model.earliestDay}T12:00:00Z`),
    "UTC",
    "monthDay"
  );
  return (
    <View style={styles.footer}>
      {model.error === null ? null : (
        <AppText color={colors.inkSecondary} font="meta">
          {`Some sets didn’t load. ${failureMessage(model.error)}`}
        </AppText>
      )}
      <PillButton
        disabled={model.isPending}
        kind="secondary"
        onPress={() => {
          model.showEarlier();
        }}
        testID="sets-earlier"
        title={
          model.isPending ? "Loading sets" : `Show sets before ${earliest}`
        }
      />
    </View>
  );
};

/** What stands in for the sets when there are none to list, or null to list them. */
const setsPlaceholder = (model: RecentSetsModel) => {
  if (model.upcoming.length > 0 || model.past.length > 0) {
    return null;
  }
  if (model.error !== null) {
    return (
      <EmptyState
        actions={
          <PillButton
            kind="secondary"
            onPress={() => {
              void model.refresh();
            }}
            title="Try again"
          />
        }
        artwork="alert"
        description={failureMessage(model.error)}
        title="Sets didn’t load"
      />
    );
  }
  return model.isPending ? (
    <View style={styles.status}>
      <ReadStatus error={null} />
    </View>
  ) : (
    <EmptyState
      actions={<EarlierSets model={model} />}
      artwork="songs"
      description="Nothing from the last month or the next two weeks."
      title="No sets"
    />
  );
};

/** The sets coming up and the ones just played, to plan the next one against. */
export const RecentSetsScreen = () => {
  const model = useRecentSets();
  const pull = usePullToRefresh(model.refresh);
  const placeholder = setsPlaceholder(model);
  const refreshControl = <RefreshControl {...pull} />;
  const { serviceTypeId, serviceTypes, timeZone } = model;
  const current = serviceTypes.find(({ id }) => id === serviceTypeId);
  const sections: { title: string; data: readonly DatedPlan[] }[] = [
    { title: "Coming up", data: model.upcoming },
    { title: "Played", data: model.past },
  ].filter(({ data }) => data.length > 0);
  return (
    <>
      <Stack.Screen
        options={{
          unstable_headerRightItems: () => [
            accountHeaderItem(),
            ...serviceTypeMenu(model),
          ],
        }}
      />
      {placeholder !== null || serviceTypeId === null ? (
        <ScrollView
          contentContainerStyle={model.isPending ? null : styles.empty}
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={refreshControl}
        >
          <SongsSwitch view="sets" />
          <View style={model.isPending ? null : styles.placeholder}>
            {placeholder}
          </View>
        </ScrollView>
      ) : (
        <SectionList
          ListHeaderComponent={<SongsSwitch view="sets" />}
          ListFooterComponent={<EarlierSets model={model} />}
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          // A set's songs are read when its card is made, so make only what is near the screen.
          initialNumToRender={3}
          keyExtractor={({ id }) => id}
          refreshControl={refreshControl}
          renderItem={({ item }) => (
            <SetCard
              plan={item}
              serviceTypeId={serviceTypeId}
              timeZone={timeZone}
            />
          )}
          renderSectionHeader={({ section }) => (
            <View style={styles.header}>
              <SectionHeader
                accessory={
                  // Which service this is, once, when there is more than one to choose from.
                  serviceTypes.length > 1 && section === sections[0] ? (
                    <AppText color={colors.inkSecondary} font="sectionLabel">
                      {current?.name}
                    </AppText>
                  ) : undefined
                }
                title={section.title}
              />
            </View>
          )}
          sections={sections}
          stickySectionHeadersEnabled={false}
          testID="recent-sets"
          windowSize={3}
        />
      )}
    </>
  );
};
