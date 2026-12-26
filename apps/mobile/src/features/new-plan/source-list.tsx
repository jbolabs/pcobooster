import {
  datedPlanLabel,
  matchesPlanSearch,
  suggestPlanSources,
} from "@pcobooster/planning-center-models/new-plan";
import { matchesSearchText } from "@pcobooster/planning-center-models/search-text";
import { Fragment } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { PillButton } from "../../components/pill-button";
import { SectionHeader } from "../../components/section-header";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { playHaptic } from "../../design/haptics";
import { Spacing } from "../../design/metrics";
import { useAccessibilityTextSize } from "../../design/text-size";
import { ReadStatus } from "../plan/read-status";
import { planDayLabel, sameSource } from "./source";
import type { PlanSource } from "./source";
import type { PlanSources } from "./use-plan-sources";

const CHECK_SIZE = 16;
const ROW_MIN_HEIGHT = 52;

const styles = StyleSheet.create({
  groups: { gap: Spacing.xl },
  header: { paddingHorizontal: Spacing.lg },
  more: { alignItems: "center" },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: ROW_MIN_HEIGHT,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  section: { gap: Spacing.sm },
  text: { flex: 1, gap: Spacing.xxs },
  unselected: { opacity: 0 },
});

interface SourceOption {
  readonly source: PlanSource;
  readonly title: string;
  readonly subtitle?: string | null;
  /** The plan's date. */
  readonly detail?: string;
}

const optionKey = ({ source }: SourceOption): string =>
  source === null ? "blank" : `${source.kind}-${source.id}`;

const SourceRow = ({
  option,
  selected,
  onSelect,
}: {
  option: SourceOption;
  selected: boolean;
  onSelect: (source: PlanSource) => void;
}) => {
  const stacked = useAccessibilityTextSize();
  const detail =
    option.detail === undefined ? null : (
      <AppText color={colors.inkSecondary} font="rowDetail" tabular>
        {option.detail}
      </AppText>
    );
  return (
    <Pressable
      accessibilityLabel={[option.title, option.subtitle, option.detail]
        .filter((part) => part !== undefined && part !== null)
        .join(", ")}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        playHaptic("selection");
        onSelect(option.source);
      }}
      style={({ pressed }) => [
        styles.row,
        pressed ? { backgroundColor: colors.surfaceHighlight } : null,
      ]}
      testID={`new-plan-source-${optionKey(option)}`}
    >
      <View style={styles.text}>
        <AppText font="rowTitle" numberOfLines={stacked ? 3 : 2}>
          {option.title}
        </AppText>
        {option.subtitle === undefined || option.subtitle === null ? null : (
          <AppText
            color={colors.inkSecondary}
            font="rowDetail"
            numberOfLines={stacked ? 3 : 1}
          >
            {option.subtitle}
          </AppText>
        )}
        {stacked ? detail : null}
      </View>
      {stacked ? null : detail}
      <View style={selected ? null : styles.unselected}>
        <Glyph
          color={colors.ink}
          size={CHECK_SIZE}
          symbol="checkmark"
          weight="semibold"
        />
      </View>
    </Pressable>
  );
};

const SourceGroup = ({
  title,
  options,
  selected,
  onSelect,
}: {
  title: string;
  options: readonly SourceOption[];
  /** Undefined while nothing is chosen. */
  selected: PlanSource | undefined;
  onSelect: (source: PlanSource) => void;
}) =>
  options.length === 0 ? null : (
    <View style={styles.section}>
      <View style={styles.header}>
        <SectionHeader title={title} />
      </View>
      <SurfaceCard padding="none">
        {options.map((option, index) => (
          <Fragment key={optionKey(option)}>
            {index === 0 ? null : <Hairline inset={Spacing.lg} />}
            <SourceRow
              onSelect={onSelect}
              option={option}
              selected={
                selected !== undefined && sameSource(option.source, selected)
              }
            />
          </Fragment>
        ))}
      </SurfaceCard>
    </View>
  );

/** The suggestions for the date, then templates and every plan; a search narrows the last two. */
const sourceOptions = (sources: PlanSources, search: string) => {
  const searching = search !== "";
  const suggestions = searching
    ? []
    : suggestPlanSources(sources.pastPlans, sources.day);
  const suggestedIds = new Set(suggestions.map(({ plan }) => plan.id));
  const suggested: SourceOption[] = searching
    ? []
    : [
        ...suggestions.map(({ reason, ...dated }) => ({
          source: { kind: "plan" as const, id: dated.plan.id },
          title: reason,
          subtitle: datedPlanLabel(dated),
          detail: planDayLabel(dated.day),
        })),
        { source: null, title: "Blank plan" },
      ];
  const templates = (sources.templates.data ?? []).flatMap(
    ({ id, name }): SourceOption[] =>
      matchesSearchText(search, name)
        ? [{ source: { kind: "template", id }, title: name }]
        : []
  );
  const plans = sources.plans.flatMap((dated): SourceOption[] =>
    suggestedIds.has(dated.plan.id) ||
    (searching && !matchesPlanSearch(dated, search))
      ? []
      : [
          {
            source: { kind: "plan", id: dated.plan.id },
            title: datedPlanLabel(dated) ?? "Untitled",
            detail: planDayLabel(dated.day),
          },
        ]
  );
  return { suggested, templates, plans };
};

/** Everything a new plan can be copied from. */
export const SourceList = ({
  sources,
  search,
  selected,
  onSelect,
}: {
  sources: PlanSources;
  search: string;
  selected: PlanSource | undefined;
  onSelect: (source: PlanSource) => void;
}) => {
  const { history, templates } = sources;
  if (history.isPending || templates.isPending) {
    return <ReadStatus error={null} />;
  }
  const options = sourceOptions(sources, search);
  const group = { selected, onSelect };
  return (
    <View style={styles.groups}>
      {[history, templates].map((query, index) =>
        query.error === null ? null : (
          <ReadStatus
            error={query.error}
            key={index === 0 ? "history" : "templates"}
            retry={() => {
              void query.refetch();
            }}
          />
        )
      )}
      <SourceGroup options={options.suggested} title="Suggested" {...group} />
      <SourceGroup options={options.templates} title="Templates" {...group} />
      <SourceGroup options={options.plans} title="Plans" {...group} />
      {search !== "" &&
      options.templates.length + options.plans.length === 0 ? (
        <AppText
          color={colors.inkSecondary}
          font="rowDetail"
          style={{ textAlign: "center" }}
        >
          No matches
        </AppText>
      ) : null}
      {history.hasNextPage ? (
        <View style={styles.more}>
          <PillButton
            disabled={history.isFetchingNextPage}
            kind="secondary"
            onPress={() => {
              void history.fetchNextPage();
            }}
            title={
              history.isFetchingNextPage
                ? "Loading plans…"
                : "Load earlier plans"
            }
          />
        </View>
      ) : null}
    </View>
  );
};
