import { useRouter } from "expo-router";
import { Pressable, StyleSheet } from "react-native";

import { Glyph } from "../../components/glyph";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import type { ServicesAgenda } from "../services/use-services-agenda";
import { weeksHref, weeksTestIds } from "./routes";

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.md, marginHorizontal: Spacing.lg },
  row: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 56,
    paddingHorizontal: Spacing.lg,
  },
});

/** The way to who serves over the coming weeks, above the plans themselves. */
export const WeeksLink = ({
  agenda: { selectedIds, serviceTypes },
}: {
  agenda: Pick<ServicesAgenda, "selectedIds" | "serviceTypes">;
}) => {
  const router = useRouter();
  const serviceType = serviceTypes.all.find(({ id }) => selectedIds.has(id));
  if (serviceType === undefined) {
    return null;
  }
  return (
    <SurfaceCard padding="none" style={styles.card}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          router.push(weeksHref(serviceType.id));
        }}
        style={({ pressed }) => [
          styles.row,
          pressed ? { backgroundColor: colors.surfaceHighlight } : null,
        ]}
        testID={weeksTestIds.link}
      >
        <AppText font="rowTitle">Weeks</AppText>
        <Glyph color={colors.inkTertiary} size={13} symbol="chevronRight" />
      </Pressable>
    </SurfaceCard>
  );
};
