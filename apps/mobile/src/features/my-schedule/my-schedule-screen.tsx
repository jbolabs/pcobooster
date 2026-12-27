import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  dayToBlock,
  joinPositions,
  monthKeyOf,
  pickDay,
  requestNote,
  statusByDay,
} from "@pcobooster/planning-center-models/my-schedule";
import type {
  DaySpan,
  MyScheduleService,
} from "@pcobooster/planning-center-models/my-schedule";
import { useQueryClient } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { Fragment, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Keyboard,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import type { ScrollViewInstance } from "react-native";

import { usePullToRefresh } from "../../app-shell/connection";
import { useProductClient } from "../../app-shell/queries";
import { CardHeader } from "../../components/card-header";
import { Hairline } from "../../components/hairline";
import { InfoBanner } from "../../components/info-banner";
import { LoadingOrOffline, OfflineNotice } from "../../components/offline";
import { PillButton } from "../../components/pill-button";
import { SkeletonRow } from "../../components/skeleton";
import { SurfaceCard } from "../../components/surface-card";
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
import { SongsToLearn } from "./songs-to-learn";
import { useMySchedule } from "./use-my-schedule";
import type { MyScheduleModel } from "./use-my-schedule";
import { refreshRowTimes } from "./use-row-times";
import { useSongsToLearn } from "./use-songs-to-learn";

/** Lets the last blocked days scroll clear of the Undo bar over the tab bar. */
const UNDO_BAR_CLEARANCE = 92;
/** At least the rows a screen shows before it is scrolled. */
const FIRST_ROWS = 6;
/** The next few services, so their songs stay in view; one more is never hidden alone. */
const COLLAPSED_SERVICES = 3;

const styles = StyleSheet.create({
  belowMonth: { paddingBottom: Spacing.lg, paddingHorizontal: Spacing.lg },
  content: {
    gap: Spacing.md,
    paddingBottom: UNDO_BAR_CLEARANCE,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
  },
  footer: { alignItems: "flex-start", padding: Spacing.lg },
  scroll: { backgroundColor: colors.surfaceCanvas },
  plain: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm + 2 },
});

/** A card of rows under its heading, with a line between rows. */
const Section = ({
  title,
  count,
  accessory,
  children,
}: {
  title: string;
  count: number;
  accessory?: ReactNode;
  children: ReactNode;
}) => (
  <SurfaceCard padding="none">
    <CardHeader
      accessory={accessory}
      summary={count === 0 ? null : String(count)}
      title={title}
    />
    {children}
  </SurfaceCard>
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

/** What else is on a request's day, when it matters to the answer. */
const noteOn = (
  entry: MyScheduleEntry,
  { entries, blockedDates, orgTimeZone }: MyScheduleModel
): string | null =>
  entry.status === "pending"
    ? requestNote(entry, entries, blockedDates, orgTimeZone)
    : null;

/** Accepts every request with nothing else on its day. The rest say why they are left. */
const AcceptTogether = ({
  clear,
  isEvery,
  model,
}: {
  clear: readonly MyScheduleService<MyScheduleEntry>[];
  isEvery: boolean;
  model: MyScheduleModel;
}) => (
  <PillButton
    onPress={() => {
      void model.answer(
        clear.flatMap(({ positions }) => positions),
        "accept"
      );
    }}
    size="small"
    testID={myScheduleTestIds.acceptAll}
    title={isEvery ? "Accept all" : `Accept ${clear.length}`}
  />
);

const Entries = ({
  services,
  model,
  acceptsAlone = false,
  onScreen,
  onSeparate,
}: {
  services: readonly MyScheduleService<MyScheduleEntry>[];
  model: MyScheduleModel;
  acceptsAlone?: boolean;
  /** How many of the rows are on screen, or have been. */
  onScreen: number;
  onSeparate: (planId: string) => void;
}) => {
  const router = useRouter();
  const toasts = useToasts();
  const openPlanningCenter = async (planId: string) => {
    try {
      await Linking.openURL(
        `https://services.planningcenteronline.com/plans/${planId}`
      );
    } catch {
      toasts.showError("Couldn’t open Planning Center.");
    }
  };
  return services.map(({ service: entry, positions }, index) => (
    <Fragment key={entry.id}>
      {index > 0 ? <Hairline color={colors.hairlineSubtle} /> : null}
      <ScheduleEntryRow
        service={entry}
        positions={positions}
        isOnScreen={index < onScreen}
        note={noteOn(entry, model)}
        acceptsAlone={acceptsAlone}
        onAccept={() => {
          void model.answer(positions, "accept");
        }}
        onDecline={() => {
          const blockDay = model.knowsBlocked
            ? dayToBlock(entry, model.blockedDates, model.orgTimeZone)
            : null;
          requestDecline(
            { service: entry, positions },
            {
              blockDay,
              entries: model.entries,
              orgTimeZone: model.orgTimeZone,
              onDecline: (reason, alsoBlocks) => {
                void (async () => {
                  const isDeclined = await model.answer(
                    positions,
                    "decline",
                    reason
                  );
                  // Blocking declines what is unanswered that day, so a refused answer comes first.
                  if (isDeclined && alsoBlocks && blockDay !== null) {
                    await model.block(
                      { startDay: blockDay, endDay: blockDay },
                      reason
                    );
                  }
                })();
              },
              onOpenPlanningCenter: () => {
                void openPlanningCenter(entry.planId);
              },
            }
          );
        }}
        onSeparate={() => {
          onSeparate(entry.planId);
        }}
        onOpen={() => {
          router.push(`/services/${entry.serviceTypeId}/plans/${entry.planId}`);
        }}
      />
    </Fragment>
  ));
};

/** Requests to answer, what is coming up and its songs, a month to block days on, and days blocked. */
export const MyScheduleScreen = () => {
  const model = useMySchedule();
  const cache = useQueryClient();
  const { scope } = useProductClient();
  const songs = useSongsToLearn(model.entries, model.orgTimeZone);
  const now = useClock().now();
  const todayKey = formatCalendarDayInTimeZone(now, model.orgTimeZone);
  const [month, setMonth] = useState(() => monthKeyOf(todayKey));
  const [picked, setPicked] = useState<DaySpan | null>(null);
  /** Plans whose positions the person chose to answer one by one. */
  const [separate, setSeparate] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const separatePlan = (planId: string) => {
    setSeparate(new Set([...separate, planId]));
  };
  const [hasScrolled, setHasScrolled] = useState(false);
  const firstRows = hasScrolled ? Number.POSITIVE_INFINITY : FIRST_ROWS;
  const requests = joinPositions(model.pending, separate);
  const clear = requests.filter(
    ({ service }) => noteOn(service, model) === null
  );
  const upcoming = joinPositions(model.confirmed, separate);
  const [showsAll, setShowsAll] = useState(false);
  const listed =
    showsAll || upcoming.length <= COLLAPSED_SERVICES + 1
      ? upcoming
      : upcoming.slice(0, COLLAPSED_SERVICES);
  const pull = usePullToRefresh(
    async () =>
      await Promise.all([
        model.refresh(),
        songs.refresh(),
        refreshRowTimes(cache, scope),
      ])
  );
  const headerHeight = useHeaderHeight();
  const scroll = useRef<ScrollViewInstance>(null);
  const calendarTop = useRef(0);
  /** Where the page is scrolled to, and where the songs start on it. */
  const view = useRef({
    top: 0,
    height: 0,
    songsTop: Number.POSITIVE_INFINITY,
  });
  const [songsOnScreen, setSongsOnScreen] = useState(false);
  const trackSongs = (change: Partial<typeof view.current>) => {
    view.current = { ...view.current, ...change };
    const { top, height, songsTop } = view.current;
    if (top + height > songsTop) {
      setSongsOnScreen(true);
    }
  };

  /** Closes the panel on the calendar, where the days now show as blocked. */
  const finishBlocking = () => {
    Keyboard.dismiss();
    setPicked(null);
    // After the panel and any declined request have left the page.
    requestAnimationFrame(() => {
      scroll.current?.scrollTo({
        // The page scrolls under the navigation bar.
        y: calendarTop.current - headerHeight - Spacing.sm,
        animated: true,
      });
    });
  };

  // Requests and what is coming up go above the calendar and can be any height, so the calendar
  // waits for them: drawn now, it would jump down once they arrive.
  if (!model.isLoaded && model.scheduleError === null) {
    return (
      <>
        <Stack.Screen options={{ title: "My schedule" }} />
        <ScrollView
          // Its own view: one reused for the page wouldn't report its height again.
          key="loading"
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          style={styles.scroll}
        >
          <LoadingOrOffline>
            <SurfaceCard>
              <SkeletonRow
                detailWidth={180}
                showsAvatar={false}
                titleWidth={140}
              />
              <SkeletonRow
                detailWidth={120}
                showsAvatar={false}
                titleWidth={100}
              />
            </SurfaceCard>
          </LoadingOrOffline>
        </ScrollView>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "My schedule" }} />
      <ScrollView
        key="page"
        ref={scroll}
        // Only the reason field needs room; the decline prompt keeps its own.
        automaticallyAdjustKeyboardInsets={picked !== null}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl {...pull} />}
        onLayout={({ nativeEvent }) => {
          trackSongs({ height: nativeEvent.layout.height });
        }}
        onScroll={({ nativeEvent }) => {
          trackSongs({ top: nativeEvent.contentOffset.y });
        }}
        onScrollBeginDrag={() => {
          setHasScrolled(true);
        }}
        scrollEventThrottle={100}
        style={styles.scroll}
        testID={myScheduleTestIds.screen}
      >
        {model.isLoaded ? <OfflineNotice inset={false} /> : null}
        {model.scheduleError === null ? null : (
          <Failure
            detail={model.scheduleError}
            onRetry={() => {
              model.retrySchedule();
            }}
            title="Couldn’t load your schedule."
          />
        )}
        {model.pending.length === 0 ? null : (
          <Section
            accessory={
              clear.length < 2 ? null : (
                <AcceptTogether
                  clear={clear}
                  isEvery={clear.length === requests.length}
                  model={model}
                />
              )
            }
            count={requests.length}
            title="Waiting for your answer"
          >
            <Entries
              acceptsAlone={requests.length === 1}
              services={requests}
              model={model}
              onScreen={firstRows}
              onSeparate={separatePlan}
            />
          </Section>
        )}
        {model.isLoaded ? (
          <Section count={upcoming.length} title="Coming up">
            <Entries
              services={listed}
              model={model}
              onScreen={firstRows - requests.length}
              onSeparate={separatePlan}
            />
            {listed.length === upcoming.length ? null : (
              <>
                <Hairline color={colors.hairlineSubtle} />
                <View style={styles.footer}>
                  <PillButton
                    kind="secondary"
                    onPress={() => {
                      setShowsAll(true);
                    }}
                    size="small"
                    testID={myScheduleTestIds.allComing}
                    title={`Show all ${upcoming.length}`}
                  />
                </View>
              </>
            )}
            {model.confirmed.length === 0 ? (
              <AppText
                color={colors.inkSecondary}
                font="rowDetail"
                style={styles.plain}
              >
                Nothing scheduled.
              </AppText>
            ) : null}
          </Section>
        ) : null}
        <SongsToLearn
          isOnScreen={songsOnScreen}
          model={songs}
          onTop={(songsTop) => {
            trackSongs({ songsTop });
          }}
          todayKey={todayKey}
        />
        <View
          onLayout={({ nativeEvent }) => {
            calendarTop.current = nativeEvent.layout.y;
          }}
        >
          <SurfaceCard padding="none">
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
            <View style={styles.belowMonth}>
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
                        finishBlocking();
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
          </SurfaceCard>
        </View>
        {model.blockoutsError === null ? null : (
          <Failure
            detail={model.blockoutsError}
            onRetry={() => {
              model.retryBlockouts();
            }}
            title="Couldn’t load your blocked days."
          />
        )}
        {model.blockouts.length === 0 ? null : (
          <Section count={model.blockouts.length} title="Blocked">
            {model.blockouts.map((blockout, index) => (
              <Fragment key={blockout.id}>
                {index > 0 ? <Hairline color={colors.hairlineSubtle} /> : null}
                <BlockoutRow
                  blockout={blockout}
                  onUnblock={() => {
                    model.unblock(blockout);
                  }}
                />
              </Fragment>
            ))}
          </Section>
        )}
      </ScrollView>
    </>
  );
};
