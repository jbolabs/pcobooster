import { useRouter } from "expo-router";
import { Pressable, StyleSheet } from "react-native";

import { Glyph } from "../../components/glyph";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import type { ServicesAgenda } from "../services/use-services-agenda";
import { unansweredHref, weeksHref, weeksTestIds } from "./routes";

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.md, marginHorizontal: Spacing.lg },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: 56,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  title: { flex: 1 },
});

/** A row on its own that opens another screen. */
const LinkCard = ({
  title,
  href,
  testID,
}: {
  title: string;
  href: string;
  testID: string;
}) => {
  const router = useRouter();
  return (
    <SurfaceCard padding="none" style={styles.card}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          router.push(href);
        }}
        style={({ pressed }) => [
          styles.row,
          pressed ? { backgroundColor: colors.surfaceHighlight } : null,
        ]}
        testID={testID}
      >
        <AppText font="rowTitle" style={styles.title}>
          {title}
        </AppText>
        <Glyph color={colors.inkTertiary} size={13} symbol="chevronRight" />
      </Pressable>
    </SurfaceCard>
  );
};

/** The way to who serves over the coming weeks, above the plans themselves. */
export const WeeksLink = ({
  agenda: { selectedIds, serviceTypes },
}: {
  agenda: Pick<ServicesAgenda, "selectedIds" | "serviceTypes">;
}) => {
  const serviceType = serviceTypes.all.find(({ id }) => selectedIds.has(id));
  return serviceType === undefined ? null : (
    <LinkCard
      href={weeksHref(serviceType.id)}
      testID={weeksTestIds.link}
      title="Weeks"
    />
  );
};

/** The way from the weeks to who hasn’t responded; nothing once everyone has. */
export const UnansweredLink = ({
  serviceTypeId,
  count,
}: {
  serviceTypeId: string;
  /** How many people that is. */
  count: number;
}) =>
  count === 0 ? null : (
    <LinkCard
      href={unansweredHref(serviceTypeId)}
      testID={weeksTestIds.unansweredLink}
      title={`${count === 1 ? "1 person hasn’t" : `${count} people haven’t`} responded`}
    />
  );
