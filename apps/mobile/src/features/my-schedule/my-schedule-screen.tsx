import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  monthKeyOf,
  pickDay,
  requestNote,
  statusByDay,
} from "@pcobooster/planning-center-models/my-schedule";
import type { DaySpan } from "@pcobooster/planning-center-models/my-schedule";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import type { ReactNode } from "react";
import {
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { InfoBanner } from "../../components/info-banner";
import { PillButton } from "../../components/pill-button";
import { SectionHeader } from "../../components/section-header";
import { SkeletonRow } from "../../components/skeleton";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { useClock } from "../../lib/environment";
import { useToasts } from "../../lib/toasts";
import { BlockPanel } from "./block-panel";
import { requestDecline } from "./confirm-decline";
import type { MyScheduleEntry } from "./data";
import { myScheduleTestIds } from "./routes";
import { ScheduleMonth } from "./schedule-month";
import { BlockoutRow, ScheduleEntryRow } from "./schedule-rows";
import { useMySchedule } from "./use-my-schedule";
import type { MyScheduleModel } from "./use-my-schedule";

const styles = StyleSheet.create({
  content: {
    gap: Spacing.xxl,
    paddingBottom: Spacing.xxxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
  },
  scroll: { backgroundColor: colors.surfaceCanvas },
  section: { gap: Spacing.xs },
});

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <View style={styles.section}>
    <SectionHeader title={title} />
    {children}
  </View>
);

const Failure = ({
  title,
  detail,
  onRetry,
}: {
  title: string;
  detail: string;
  onRetry: () => void;
}) => (
  <InfoBanner
    action={
      <PillButton kind="outline" onPress={onRetry} size="small" title="Retry" />
    }
    message={`${title} ${detail}`}
    tone="destructive"
  />
);

const Entries = ({
  entries,
  model,
}: {
  entries: readonly MyScheduleEntry[];
  model: MyScheduleModel;
}) => {
  const router = useRouter();
  const toasts = useToasts();
  const openPlanningCenter = async (planId: string) => {
    try {
      await Linking.openURL(
        `https://services.planningcenteronline.com/plans/${planId}`
      );
    } catch {
      toasts.showError("Couldn't open Planning Center.");
    }
  };
  return entries.map((entry) => (
    <ScheduleEntryRow
      entry={entry}
      key={entry.id}
      note={
        entry.status === "pending"
          ? requestNote(
              entry,
              model.entries,
              model.blockedDates,
              model.orgTimeZone
            )
          : null
      }
      onAccept={() => {
        void model.answer(entry, "accept");
      }}
      onDecline={() => {
        requestDecline(entry, {
          onDecline: (reason) => {
            void model.answer(entry, "decline", reason);
          },
          onOpenPlanningCenter: () => {
            void openPlanningCenter(entry.planId);
          },
        });
      }}
      onOpen={() => {
        router.push(`/services/${entry.serviceTypeId}/plans/${entry.planId}`);
      }}
    />
  ));
};

/** Requests to answer, a month to block days on, what is coming up, and the days blocked. */
export const MyScheduleScreen = () => {
  const model = useMySchedule();
  const now = useClock().now();
  const todayKey = formatCalendarDayInTimeZone(now, model.orgTimeZone);
  const [month, setMonth] = useState(() => monthKeyOf(todayKey));
  const [picked, setPicked] = useState<DaySpan | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  return (
    <>
      <Stack.Screen options={{ title: "My schedule" }} />
      <ScrollView
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            onRefresh={() => {
              setIsRefreshing(true);
              void (async () => {
                await model.refresh();
                setIsRefreshing(false);
              })();
            }}
            refreshing={isRefreshing}
          />
        }
        style={styles.scroll}
        testID={myScheduleTestIds.screen}
      >
        {model.scheduleError === null ? null : (
          <Failure
            detail={model.scheduleError}
            onRetry={() => {
              model.retrySchedule();
            }}
            title="Couldn't load your schedule."
          />
        )}
        {model.pending.length === 0 ? null : (
          <Section title="Waiting for your answer">
            <Entries entries={model.pending} model={model} />
          </Section>
        )}
        <View>
          <ScheduleMonth
            blocked={model.blockedDates}
            month={month}
            onMonthChange={setMonth}
            onPick={(dayKey) => {
              setPicked((current) => pickDay(current, dayKey));
            }}
            picked={picked}
            statuses={statusByDay(model.entries, model.orgTimeZone)}
            todayKey={todayKey}
          />
          {picked === null || !model.isLoaded ? (
            <AppText color={colors.inkSecondary} font="meta">
              Tap the first and last day you’re away.
            </AppText>
          ) : (
            <BlockPanel
              entries={model.entries}
              isSaving={model.isBlocking}
              onBlock={(reason) => {
                void (async () => {
                  if (await model.block(picked, reason)) {
                    setPicked(null);
                  }
                })();
              }}
              onCancel={() => {
                setPicked(null);
              }}
              orgTimeZone={model.orgTimeZone}
              picked={picked}
            />
          )}
        </View>
        {model.scheduleError !== null && !model.isLoaded ? null : (
          <Section title="Coming up">
            {model.isLoaded ? (
              <Entries entries={model.confirmed} model={model} />
            ) : (
              <>
                <SkeletonRow detailWidth={180} titleWidth={140} />
                <SkeletonRow detailWidth={120} titleWidth={100} />
              </>
            )}
            {model.isLoaded && model.confirmed.length === 0 ? (
              <AppText color={colors.inkSecondary} font="rowDetail">
                Nothing scheduled.
              </AppText>
            ) : null}
          </Section>
        )}
        {model.blockoutsError === null ? null : (
          <Failure
            detail={model.blockoutsError}
            onRetry={() => {
              model.retryBlockouts();
            }}
            title="Couldn't load your blocked days."
          />
        )}
        {model.blockouts.length === 0 ? null : (
          <Section title="Blocked">
            {model.blockouts.map((blockout) => (
              <BlockoutRow
                blockout={blockout}
                key={blockout.id}
                onUnblock={() => {
                  void model.unblock(blockout);
                }}
              />
            ))}
          </Section>
        )}
      </ScrollView>
    </>
  );
};
