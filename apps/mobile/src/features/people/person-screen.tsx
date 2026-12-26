import {
  blockoutsByDay,
  describeBlockoutDates,
  describeBlockoutLength,
  isAwayNow,
  upcomingBlockouts,
} from "@pcobooster/planning-center-models/blockouts";
import { orgCalendarDaysRefMinusItem } from "@pcobooster/planning-center-models/calendar";
import {
  describeTiredness,
  measureTiredness,
  TIREDNESS_LABELS,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useState } from "react";
import type { ReactNode } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import { usePullToRefresh } from "../../app-shell/connection";
import { isPad } from "../../app-shell/is-pad";
import { useNavigationPath } from "../../app-shell/use-navigation-path";
import { CardCell, CardCells } from "../../components/card-cells";
import { CardHeader } from "../../components/card-header";
import { EmptyState } from "../../components/empty-state";
import { Glyph } from "../../components/glyph";
import { InfoBanner } from "../../components/info-banner";
import { MonthButtons } from "../../components/month-buttons";
import { LoadingOrOffline } from "../../components/offline";
import { PersonAvatar } from "../../components/person-avatar";
import { PillButton } from "../../components/pill-button";
import { SectionHeader } from "../../components/section-header";
import { Skeleton, SkeletonRow } from "../../components/skeleton";
import { StatusBadge } from "../../components/status-badge";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useAccessibilityTextSize } from "../../design/text-size";
import { useOrgTimeZone } from "../../lib/environment";
import { planHref } from "../plan/reads";
import type { PlanIds } from "../plan/reads";
import { useOpenPlanningCenterPerson } from "../plan/roster-links";
import { AnswerMenu } from "./answer-menu";
import type { CommitmentChange } from "./commitment-answers";
import {
  commitmentGroups,
  commitmentLines,
  commitmentPlan,
  describeAssignment,
  describeCommitment,
  describeMonth,
  formatMonthDay,
  nextServingPlan,
  parseMonthParam,
} from "./person-detail";
import { peopleTestIds } from "./routes";
import { SchedulePersonButton } from "./schedule-person";
import {
  describeCadence,
  describeDaysAgo,
  describePersonTiredness,
  describeSignal,
  formatWeekdayDayKey,
} from "./team-health";
import type { MonthDay, PersonDetail } from "./types";
import { useCommitmentChanges } from "./use-commitment-changes";
import { usePersonDetail } from "./use-person-detail";
import type { PersonDetailModel } from "./use-person-detail";

const capitalized = (text: string): string =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** Fits "Wed, Sep 30" at the default text size. */
const DAY_WIDTH = 86;
const DIMMED_OPACITY = 0.55;

const styles = StyleSheet.create({
  answer: { paddingHorizontal: Spacing.lg },
  card: { marginHorizontal: Spacing.lg },
  // The header's line covers the first row's own.
  cardBody: { marginTop: -StyleSheet.hairlineWidth },
  commitment: {
    alignItems: "center",
    borderTopColor: colors.hairlineSubtle,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
  },
  commitmentStacked: { alignItems: "stretch", flexDirection: "column" },
  commitmentText: {
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  content: {
    gap: Spacing.lg,
    paddingBottom: Spacing.xxxl,
    paddingTop: Spacing.sm,
  },
  empty: { paddingTop: Spacing.huge },
  fact: {
    alignItems: "center",
    borderTopColor: colors.hairlineSubtle,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  factText: {
    alignItems: "center",
    columnGap: Spacing.md,
    flex: 1,
    flexDirection: "row",
  },
  /** With a second line under the value, the label stays beside the first. */
  factTextDetailed: { alignItems: "flex-start" },
  factTextStacked: {
    alignItems: "stretch",
    flexDirection: "column",
    rowGap: Spacing.xxs,
  },
  factValue: { alignItems: "flex-end", flexShrink: 1, marginLeft: "auto" },
  fills: { flex: 1 },
  groupTitle: {
    borderTopColor: colors.hairlineSubtle,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.lg,
    paddingHorizontal: Spacing.lg,
  },
  heading: { paddingHorizontal: Spacing.lg },
  headerText: { flex: 1, gap: Spacing.xxs },
  message: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  pressed: { backgroundColor: colors.surfaceHighlight },
  dated: {
    alignItems: "baseline",
    flex: 1,
    flexDirection: "row",
    gap: Spacing.md,
  },
  datedStacked: { flexDirection: "column", gap: Spacing.xxs },
  opens: { alignItems: "center", flexDirection: "row", gap: Spacing.md },
  opensText: { flex: 1, gap: Spacing.xxs },
  row: {
    borderTopColor: colors.hairlineSubtle,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: Spacing.xxs,
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  rowTitle: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
  scroll: { backgroundColor: colors.surfaceCanvas },
});

const Chevron = () => (
  <Glyph
    color={colors.inkTertiary}
    size={13}
    symbol="chevronRight"
    weight="semibold"
    width={8}
  />
);

/** A titled card with an optional trailing accessory. */
const Card = ({
  title,
  subtitle,
  accessory,
  children,
  testID,
}: {
  title: string;
  subtitle?: string;
  accessory?: ReactNode;
  children: ReactNode;
  testID?: string;
}) => (
  <SurfaceCard padding="none" style={styles.card}>
    <View testID={testID}>
      <CardHeader accessory={accessory} summary={subtitle} title={title} />
      <View style={styles.cardBody}>{children}</View>
    </View>
  </SurfaceCard>
);

/**
 * A label and its value on one line, or the value under the label at accessibility text sizes;
 * pressable when it opens something.
 */
const Fact = ({
  label,
  value,
  detail,
  onPress,
}: {
  label: string;
  value: string;
  detail?: string;
  onPress?: () => void;
}) => {
  const stacked = useAccessibilityTextSize();
  const align = { textAlign: stacked ? "left" : "right" } as const;
  const body = (
    <>
      <View
        style={[
          styles.factText,
          detail === undefined ? null : styles.factTextDetailed,
          stacked ? styles.factTextStacked : null,
        ]}
      >
        <AppText color={colors.inkSecondary} font="rowDetail">
          {label}
        </AppText>
        <View style={stacked ? null : styles.factValue}>
          <AppText color={colors.ink} font="rowDetail" style={align} tabular>
            {value}
          </AppText>
          {detail === undefined ? null : (
            <AppText color={colors.inkSecondary} font="meta" style={align}>
              {detail}
            </AppText>
          )}
        </View>
      </View>
      {onPress === undefined ? null : <Chevron />}
    </>
  );
  const spoken = [label, value, detail]
    .filter((part) => part !== undefined)
    .join(", ");
  return onPress === undefined ? (
    <View accessibilityLabel={spoken} accessible style={styles.fact}>
      {body}
    </View>
  ) : (
    <Pressable
      accessibilityHint="Opens the plan"
      accessibilityLabel={spoken}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.fact, pressed ? styles.pressed : null]}
    >
      {body}
    </Pressable>
  );
};

/** Served looks back, scheduled looks ahead (the web's `ServingNumbers`). */
const ServingNumbers = ({
  rhythm,
  tirednessDays,
}: Pick<PersonDetail["person"], "rhythm" | "tirednessDays">) => {
  const score = measureTiredness(tirednessDays);
  return (
    <SurfaceCard padding="none" style={styles.card}>
      <CardCells>
        <CardCell
          label="Tiredness"
          value={`${score} ${TIREDNESS_LABELS[tirednessLevel(score)]}`}
        />
        <CardCell
          label="Served, last 30 days"
          value={String(rhythm.servedDays30)}
        />
        <CardCell
          label="Scheduled, next 30 days"
          value={String(rhythm.upcomingDays30)}
        />
        <CardCell
          label="Declined, last 6 months"
          value={
            rhythm.requests180 === 0
              ? "No requests"
              : `${rhythm.declined180} of ${rhythm.requests180}`
          }
        />
      </CardCells>
    </SurfaceCard>
  );
};

/** When they last served, when they serve next (opening that plan when this month holds it), and how often. */
const Rotation = ({
  detail,
  todayKey,
  onOpenPlan,
}: {
  detail: PersonDetail;
  todayKey: string;
  onOpenPlan: (plan: PlanIds) => void;
}) => {
  const { rhythm, monthDays, tirednessDays } = detail.person;
  const next = nextServingPlan(rhythm.nextServingOn, detail.month, monthDays);
  return (
    <Card title="Rotation">
      <Fact
        detail={
          rhythm.lastServedOn === null
            ? undefined
            : describeDaysAgo(
                orgCalendarDaysRefMinusItem(rhythm.lastServedOn, todayKey)
              )
        }
        label="Last served"
        value={
          rhythm.lastServedOn === null
            ? "Not in 6 months"
            : formatWeekdayDayKey(rhythm.lastServedOn)
        }
      />
      <Fact
        label="Next serving"
        onPress={
          next === null
            ? undefined
            : () => {
                onOpenPlan(next);
              }
        }
        value={
          rhythm.nextServingOn === null
            ? "Not scheduled"
            : formatWeekdayDayKey(rhythm.nextServingOn)
        }
      />
      <Fact
        label="Usually serves"
        value={
          rhythm.typicalGapDays === null
            ? "Not enough history"
            : capitalized(describeCadence(rhythm.typicalGapDays))
        }
      />
      <Fact label="Served, last 90 days" value={String(rhythm.servedDays90)} />
      <Fact
        detail={describeTiredness(tirednessDays, "today").join("\n")}
        label="Tiredness"
        value={describePersonTiredness(tirednessDays)}
      />
    </Card>
  );
};

/** A day they are on a plan. It opens the plan; the answer changes in place while it can. */
const CommitmentRow = ({
  entry,
  day,
  isPast,
  isBlocked,
  onOpenPlan,
  onChange,
}: {
  entry: MonthDay;
  day: string;
  isPast: boolean;
  isBlocked: boolean;
  onOpenPlan: (plan: PlanIds) => void;
  onChange: ((change: CommitmentChange) => void) | null;
}) => {
  const stacked = useAccessibilityTextSize();
  const { fontScale } = useWindowDimensions();
  const plan = commitmentPlan(entry);
  const { title, detail } = commitmentLines(entry, isBlocked);
  const text =
    onChange === null ? describeCommitment(entry) : describeAssignment(entry);
  return (
    <View
      style={[
        styles.commitment,
        stacked && onChange !== null ? styles.commitmentStacked : null,
      ]}
    >
      <Pressable
        accessibilityHint={plan === null ? undefined : "Opens the plan"}
        accessibilityLabel={`${day}, ${text}${isBlocked ? ", blocked out" : ""}`}
        accessibilityRole={plan === null ? "text" : "button"}
        disabled={plan === null}
        onPress={() => {
          if (plan !== null) {
            onOpenPlan(plan);
          }
        }}
        style={({ pressed }) => [
          styles.commitmentText,
          styles.opens,
          stacked ? null : styles.fills,
          pressed ? styles.pressed : null,
        ]}
      >
        <View
          key={stacked ? "stacked" : "beside"}
          style={[styles.dated, stacked ? styles.datedStacked : null]}
        >
          <AppText
            color={colors.inkSecondary}
            font="rowDetail"
            style={
              stacked ? null : { width: DAY_WIDTH * Math.max(1, fontScale) }
            }
            tabular
          >
            {day}
          </AppText>
          <View style={stacked ? null : styles.opensText}>
            <AppText
              color={isPast ? colors.inkSecondary : colors.ink}
              font="rowTitle"
            >
              {title}
            </AppText>
            {detail === "" ? null : (
              <AppText color={colors.inkSecondary} font="meta">
                {detail}
              </AppText>
            )}
          </View>
        </View>
        {plan === null || onChange !== null ? null : <Chevron />}
      </Pressable>
      {onChange === null ? null : (
        <View style={styles.answer}>
          <AnswerMenu
            label={`${day}, ${text}`}
            onChange={onChange}
            status={entry.status}
            testID={peopleTestIds.answer(entry.day, entry.kind)}
          />
        </View>
      )}
    </View>
  );
};

/** The month's commitments, each opening its plan's Lineup, with blocked-out days and paging. */
const Month = ({
  model,
  detail,
  onOpenPlan,
}: {
  model: PersonDetailModel;
  detail: PersonDetail;
  onOpenPlan: (plan: PlanIds) => void;
}) => {
  const zone = useOrgTimeZone();
  const changes = useCommitmentChanges({
    id: detail.person.id,
    name: model.name ?? detail.person.name,
  });
  const groups = commitmentGroups(
    detail.person.monthDays,
    detail.month,
    model.todayKey
  );
  const blocked = blockoutsByDay(detail.month, model.blockouts ?? [], zone);
  return (
    <Card
      accessory={
        <MonthButtons
          nextTestID={peopleTestIds.monthNext}
          onNext={() => {
            model.showNextMonth();
          }}
          onPrevious={() => {
            model.showPreviousMonth();
          }}
          previousTestID={peopleTestIds.monthPrevious}
        />
      }
      subtitle={describeMonth(detail.person.monthDays)}
      title={detail.month.label}
    >
      <View
        style={{ opacity: model.isShowingPlaceholder ? DIMMED_OPACITY : 1 }}
      >
        {blocked.size === 0 ? null : (
          <AppText
            color={colors.statusDeclinedText}
            font="meta"
            style={styles.message}
          >
            {`Blocked out on ${[...blocked.keys()]
              .toSorted((a, b) => a - b)
              .map((day) => formatMonthDay(detail.month, day))
              .join(", ")}`}
          </AppText>
        )}
        {groups.length === 0 ? (
          <AppText
            color={colors.inkSecondary}
            font="rowDetail"
            style={styles.message}
          >
            {`Nothing scheduled in ${detail.month.label}.`}
          </AppText>
        ) : null}
        {groups.map((group) => (
          <View key={group.title ?? "month"}>
            {group.title === null ? null : (
              <View style={styles.groupTitle}>
                <SectionHeader title={group.title} />
              </View>
            )}
            {group.entries.map((entry) => {
              const commitment = group.isPast
                ? null
                : changes.commitment(entry);
              return (
                <CommitmentRow
                  day={formatMonthDay(detail.month, entry.day)}
                  entry={entry}
                  isBlocked={blocked.has(entry.day)}
                  isPast={group.isPast}
                  key={`${entry.day}-${entry.kind}-${entry.planPersonId ?? `${entry.positionName ?? ""}-${entry.serviceTypeName ?? ""}-${entry.status ?? ""}`}`}
                  onChange={
                    commitment === null
                      ? null
                      : (change) => {
                          changes.change(commitment, change);
                        }
                  }
                  onOpenPlan={onOpenPlan}
                />
              );
            })}
          </View>
        ))}
        {detail.requestBudget.unresolvedRehearsalTimes > 0 ? (
          <AppText
            color={colors.inkSecondary}
            font="meta"
            style={styles.message}
          >
            Some rehearsal times couldn’t be loaded, so those show on the
            service date.
          </AppText>
        ) : null}
      </View>
    </Card>
  );
};

/** Upcoming dates they can't serve, read on each blockout's own calendar. */
const Blockouts = ({ model }: { model: PersonDetailModel }) => {
  const zone = useOrgTimeZone();
  const { blockouts } = model;
  const upcoming = upcomingBlockouts(blockouts ?? []);
  let body: ReactNode;
  if (blockouts !== undefined) {
    body =
      blockouts.length === 0 ? (
        <AppText
          color={colors.inkSecondary}
          font="rowDetail"
          style={styles.message}
        >
          No upcoming blockouts.
        </AppText>
      ) : (
        upcoming.map(({ blockout, laterDates }) => {
          const length = describeBlockoutLength(blockout, zone);
          const nextDates = describeBlockoutDates(
            blockout,
            zone,
            model.todayKey
          );
          const dates =
            laterDates === 0
              ? nextDates
              : `${nextDates}, then ${laterDates} more`;
          const reason =
            blockout.reason === "" ? "Blocked out" : blockout.reason;
          const away = isAwayNow(blockout, model.now);
          return (
            <View
              accessibilityLabel={[
                reason,
                away ? "Away now" : null,
                dates,
                length,
                blockout.description,
              ]
                .filter((part) => part !== null && part !== "")
                .join(", ")}
              accessible
              key={blockout.id}
              style={styles.row}
            >
              <View style={styles.rowTitle}>
                <AppText color={colors.ink} font="rowTitleEmphasized">
                  {reason}
                </AppText>
                {away ? <StatusBadge title="Away now" tone="declined" /> : null}
                {length === null ? null : (
                  <AppText color={colors.inkSecondary} font="meta" tabular>
                    {length}
                  </AppText>
                )}
              </View>
              <AppText color={colors.ink} font="rowDetail" tabular>
                {dates}
              </AppText>
              {blockout.description === "" ? null : (
                <AppText color={colors.inkSecondary} font="meta">
                  {blockout.description}
                </AppText>
              )}
            </View>
          );
        })
      );
  } else if (model.blockoutsErrorMessage === null) {
    body = (
      <View style={styles.message}>
        <Skeleton height={12} variant="text" width={180} />
      </View>
    );
  } else {
    body = (
      <View style={styles.message}>
        <InfoBanner
          action={
            <PillButton
              kind="outline"
              onPress={() => {
                void model.retryBlockouts();
              }}
              size="small"
              title="Retry"
            />
          }
          message={`Blockouts failed to load. ${model.blockoutsErrorMessage}`}
          tone="destructive"
        />
      </View>
    );
  }
  return (
    <Card
      subtitle={
        blockouts === undefined ? undefined : `${upcoming.length} upcoming`
      }
      testID={peopleTestIds.blockouts}
      title="Blockouts"
    >
      {body}
    </Card>
  );
};

/** Hidden when nothing needs attention. */
const Signals = ({ model }: { model: PersonDetailModel }) =>
  model.signals.length === 0 ? null : (
    <Card title="Signals">
      {model.signals.map((signal) => {
        const text = describeSignal(signal);
        return (
          <View accessible key={signal.kind} style={styles.row}>
            <AppText color={colors.ink} font="rowTitleEmphasized">
              {text.label}
            </AppText>
            <AppText color={colors.inkSecondary} font="meta">
              {text.detail}
            </AppText>
          </View>
        );
      })}
    </Card>
  );

const Loaded = ({
  model,
  detail,
}: {
  model: PersonDetailModel;
  detail: PersonDetail;
}) => {
  const router = useRouter();
  const navigationPath = useNavigationPath();
  const openPlan = (plan: PlanIds) => {
    router.push(navigationPath(planHref(plan, "Lineup")));
  };
  const name = model.name ?? detail.person.name;
  return (
    <>
      <View style={styles.heading}>
        <SchedulePersonButton detail={detail} model={model} name={name} />
      </View>
      {model.detailErrorMessage === null ? null : (
        <View style={styles.card}>
          <InfoBanner
            action={
              <PillButton
                kind="outline"
                onPress={() => {
                  void model.retryDetail();
                }}
                size="small"
                title="Retry"
              />
            }
            message={`Couldn’t load this month. ${model.detailErrorMessage}`}
            tone="destructive"
          />
        </View>
      )}
      <ServingNumbers
        rhythm={detail.person.rhythm}
        tirednessDays={detail.person.tirednessDays}
      />
      <Month detail={detail} model={model} onOpenPlan={openPlan} />
      <Signals model={model} />
      <Rotation
        detail={detail}
        onOpenPlan={openPlan}
        todayKey={model.todayKey}
      />
      <Blockouts model={model} />
    </>
  );
};

const Body = ({ model }: { model: PersonDetailModel }) => {
  if (model.detail !== undefined) {
    return <Loaded detail={model.detail} model={model} />;
  }
  if (model.isNotInServices) {
    return (
      <View style={styles.empty}>
        <EmptyState
          artwork="people"
          description="They’re in Planning Center People but not on a Services team or schedule yet, so there’s no serving history to show."
          title="Not in Services yet"
        />
      </View>
    );
  }
  if (model.detailErrorMessage !== null) {
    return (
      <View style={styles.empty}>
        <EmptyState
          actions={
            <PillButton
              kind="secondary"
              onPress={() => {
                void model.retryDetail();
              }}
              title="Retry"
            />
          }
          artwork="alert"
          description={model.detailErrorMessage}
          title="Person details failed to load"
        />
      </View>
    );
  }
  return (
    <LoadingOrOffline>
      <SurfaceCard padding="none" style={styles.card}>
        <SkeletonRow detailWidth={180} titleWidth={140} />
        <SkeletonRow detailWidth={120} titleWidth={100} />
        <SkeletonRow detailWidth={160} titleWidth={120} />
      </SurfaceCard>
    </LoadingOrOffline>
  );
};

/** Their face and name, then their teams and roles. */
const PersonHeading = ({
  model,
  name,
}: {
  model: PersonDetailModel;
  name: string;
}) => (
  <View style={styles.header}>
    <PersonAvatar
      name={name}
      photoUrl={model.detail?.person.photoThumbnailUrl}
      size="hero"
    />
    <View style={styles.headerText}>
      <AppText accessibilityRole="header" font="heroTitle">
        {name}
      </AppText>
      {model.subtitle === "" ? null : (
        <AppText color={colors.inkSecondary} font="rowDetail">
          {model.subtitle}
        </AppText>
      )}
    </View>
  </View>
);

/** How far down the page their name ends. */
const HEADING_NAME_BOTTOM = 48;

/** The person, scrolling. */
const PersonBody = ({
  model,
  personId,
  onHeadingHidden,
}: {
  model: PersonDetailModel;
  personId: string;
  /** Told when their name scrolls under the header, and when it comes back. */
  onHeadingHidden?: (isHidden: boolean) => void;
}) => {
  const headerHeight = useHeaderHeight();
  const pull = usePullToRefresh(model.refresh);
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      onScroll={
        onHeadingHidden === undefined
          ? undefined
          : ({ nativeEvent }) => {
              onHeadingHidden(
                nativeEvent.contentOffset.y + headerHeight > HEADING_NAME_BOTTOM
              );
            }
      }
      refreshControl={<RefreshControl {...pull} />}
      scrollEventThrottle={32}
      style={styles.scroll}
      testID={peopleTestIds.person(personId)}
    >
      {model.name === null ? null : (
        <PersonHeading model={model} name={model.name} />
      )}
      <Body model={model} />
    </ScrollView>
  );
};

/** A person beside the list on iPad. Mount it with the person's id as its key. */
export const PersonPane = ({ personId }: { personId: string }) => {
  const model = usePersonDetail(personId, null);
  return <PersonBody model={model} personId={personId} />;
};

/**
 * One person (Swift `PersonDetailView`, the web's person page): their teams and roles, serving
 * numbers and signals, the month with its schedule and blocked-out days, rotation, and upcoming
 * blockouts, titled with their name. `?month=YYYY-MM` opens another month.
 */
export const PersonScreen = () => {
  const params = useLocalSearchParams<{
    "person-id": string;
    month?: string;
  }>();
  const personId = params["person-id"] ?? "";
  const model = usePersonDetail(personId, parseMonthParam(params.month));
  const openPlanningCenter = useOpenPlanningCenterPerson();
  const title = model.name ?? "";
  const [isHeadingHidden, setIsHeadingHidden] = useState(false);
  return (
    <>
      <Stack.Screen
        options={{
          title,
          // The page itself leads with their name, so the header takes over once it's gone. On iPad
          // the tabs are there, and a name that arrives later gets a row iOS leaves uncolored.
          headerTitle: isHeadingHidden && !isPad ? title : "",
          unstable_headerRightItems: () => [
            {
              type: "button",
              label: "Open in Planning Center",
              accessibilityLabel: `Open ${title === "" ? "this person" : title} in Planning Center`,
              identifier: peopleTestIds.openPlanningCenter,
              icon: { type: "sfSymbol", name: "arrow.up.right.square" },
              onPress: () => {
                openPlanningCenter(personId);
              },
            },
          ],
        }}
      />
      {model.isFeatureOff ? (
        <View style={styles.empty}>
          <EmptyState
            artwork="people"
            description="People isn’t turned on for this account."
            title="People"
          />
        </View>
      ) : (
        <PersonBody
          model={model}
          onHeadingHidden={setIsHeadingHidden}
          personId={personId}
        />
      )}
    </>
  );
};
