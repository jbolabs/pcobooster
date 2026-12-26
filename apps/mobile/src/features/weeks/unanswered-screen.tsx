import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  askedLabel,
  unansweredPeople,
} from "@pcobooster/planning-center-models/people-to-check";
import type {
  UnansweredPerson,
  UnansweredRequest,
} from "@pcobooster/planning-center-models/people-to-check";
import { unansweredText } from "@pcobooster/planning-center-models/unanswered-text";
import { Stack, useRouter } from "expo-router";
import { useRef } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from "react-native";
import type { HostInstance } from "react-native";

import { usePullToRefresh } from "../../app-shell/connection";
import { failureMessage } from "../../app-shell/queries";
import { whileSharing } from "../../components/action-sheet";
import { CardHeader } from "../../components/card-header";
import { EmptyState } from "../../components/empty-state";
import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { HeaderAnchor } from "../../components/header-anchor";
import { pageTitleOptions } from "../../components/page-title-options";
import { PillButton } from "../../components/pill-button";
import { anchorTag } from "../../components/share-anchor";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useOrgTimeZone } from "../../lib/environment";
import { ReadStatus } from "../plan/read-status";
import { weeksTestIds } from "./routes";
import { useWeeks } from "./use-weeks";
import type { WeeksModel } from "./use-weeks";

const styles = StyleSheet.create({
  content: {
    alignSelf: "center",
    gap: Spacing.md,
    maxWidth: Metrics.readableWidth,
    paddingBottom: Spacing.xxxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    width: "100%",
  },
  empty: { flexGrow: 1, justifyContent: "center" },
  name: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },
  person: { paddingBottom: Spacing.xs },
  request: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  requestText: { flex: 1, gap: Spacing.xxs },
});

type DateOf = (planId: string) => string;

/** One date they were asked for; pressing it opens their status on that plan. */
const Request = ({
  request,
  date,
  onOpen,
}: {
  request: UnansweredRequest;
  date: string;
  onOpen: () => void;
}) => {
  const timeZone = useOrgTimeZone();
  const asked = askedLabel(request, timeZone);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => [
        styles.request,
        pressed ? { backgroundColor: colors.surfaceHighlight } : null,
      ]}
      testID={weeksTestIds.request(request.person.planPersonId)}
    >
      <View style={styles.requestText}>
        <AppText font="rowDetail" tabular>
          {date}
        </AppText>
        <AppText color={colors.inkSecondary} font="meta" tabular>
          {asked === null
            ? request.position.name
            : `${request.position.name} · ${asked}`}
        </AppText>
      </View>
      <Glyph color={colors.inkTertiary} size={13} symbol="chevronRight" />
    </Pressable>
  );
};

const PeopleCard = ({
  serviceTypeId,
  people,
  verb,
  dateOf,
}: {
  serviceTypeId: string;
  people: readonly UnansweredPerson[];
  verb: "responded" | "been notified";
  dateOf: DateOf;
}) => {
  const router = useRouter();
  if (people.length === 0) {
    return null;
  }
  return (
    <SurfaceCard padding="none">
      <CardHeader
        title={`${people.length === 1 ? "1 person hasn’t" : `${people.length} people haven’t`} ${verb}`}
      />
      {people.map(({ key, person, requests }, index) => (
        <View key={key}>
          {index === 0 ? null : (
            <Hairline color={colors.hairlineSubtle} inset={Spacing.lg} />
          )}
          <View style={styles.person}>
            <AppText font="rowTitle" style={styles.name}>
              {person.name}
            </AppText>
            {requests.map((request) => (
              <Request
                date={dateOf(request.planId)}
                key={request.person.planPersonId}
                onOpen={() => {
                  router.push({
                    pathname: "/lineup-person",
                    params: {
                      serviceTypeId,
                      planId: request.planId,
                      teamId: request.position.teamId,
                      positionId: request.position.id,
                      personId: request.person.personId ?? request.person.id,
                    },
                  });
                }}
                request={request}
              />
            ))}
          </View>
        </View>
      ))}
    </SurfaceCard>
  );
};

/** What to show in place of the list: a failure, loading, or that nobody is left. */
const Placeholder = ({ model }: { model: WeeksModel }) => {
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
        title="Requests didn’t load"
      />
    );
  }
  return model.isPending ? (
    <ReadStatus error={null} />
  ) : (
    <EmptyState
      artwork="services"
      description="New requests appear here."
      title="Everyone has responded"
    />
  );
};

/** Everyone still to answer over the coming weeks, once each, with every date they were asked. */
export const UnansweredScreen = () => {
  const model = useWeeks();
  const pull = usePullToRefresh(model.refresh);
  const timeZone = useOrgTimeZone();
  const anchor = useRef<HostInstance>(null);
  const { serviceTypeId, serviceTypes, weeks } = model;
  const serviceType = serviceTypes.find(({ id }) => id === serviceTypeId);
  const dates = new Map(
    weeks.map(({ plan, dateKey }) => [
      plan.id,
      formatCalendarDateLabel(new Date(dateKey), timeZone, "weekdayMonthDay"),
    ])
  );
  const dateOf: DateOf = (planId) => dates.get(planId) ?? "";
  // With a week missing, nobody can say that this is everyone.
  const ready = !model.isPending && model.error === null;
  const { asked, unsent } = unansweredPeople(
    ready
      ? weeks.map(({ plan, groups }) => ({
          planId: plan.id,
          groups: groups ?? [],
        }))
      : []
  );
  const isEmpty = asked.length === 0 && unsent.length === 0;
  const share = () => {
    void whileSharing(
      async () =>
        await Share.share(
          { message: unansweredText(asked, dateOf) },
          { anchor: anchorTag(anchor.current) }
        )
    );
  };
  return (
    <>
      <Stack.Screen
        options={{
          ...pageTitleOptions("Unanswered", serviceType?.name),
          unstable_headerRightItems: () =>
            asked.length === 0
              ? []
              : [
                  {
                    type: "button" as const,
                    label: "Share",
                    accessibilityLabel: "Share who hasn’t responded",
                    icon: {
                      type: "sfSymbol" as const,
                      name: "square.and.arrow.up" as const,
                    },
                    onPress: share,
                  },
                ],
        }}
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          isEmpty && !model.isPending ? styles.empty : null,
        ]}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl {...pull} />}
        testID={weeksTestIds.unanswered}
      >
        {isEmpty ? <Placeholder model={model} /> : null}
        <PeopleCard
          dateOf={dateOf}
          people={asked}
          serviceTypeId={serviceTypeId}
          verb="responded"
        />
        <PeopleCard
          dateOf={dateOf}
          people={unsent}
          serviceTypeId={serviceTypeId}
          verb="been notified"
        />
      </ScrollView>
      <HeaderAnchor ref={anchor} />
    </>
  );
};
