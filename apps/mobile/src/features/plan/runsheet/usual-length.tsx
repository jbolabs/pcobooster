import { formatDuration } from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { isOffUsualLength } from "@pcobooster/planning-center-models/usual-length";
import { View } from "react-native";

import { PillButton } from "../../../components/pill-button";
import { AppText } from "../../../design/app-text";
import { colors } from "../../../design/colors";
import { useUsualLength } from "./use-usual-length";

/** What the item really takes, offered while the plan can still change. */
export const UsualLength = ({
  item,
  serviceTypeId,
  canEdit,
  onUse,
}: {
  item: PlanItem;
  serviceTypeId: string;
  canEdit: boolean;
  onUse: (lengthText: string) => void;
}) => {
  const usual = useUsualLength(item, serviceTypeId);
  const label =
    usual !== null && isOffUsualLength(item.length, usual)
      ? formatDuration(usual)
      : null;
  if (label === null) {
    return null;
  }
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <AppText font="meta" color={colors.inkSecondary}>
        {`Usually runs ${label}`}
      </AppText>
      {canEdit ? (
        <PillButton
          title="Use"
          kind="secondary"
          size="small"
          accessibilityHint={`Sets the length to ${label}`}
          testID="plan-item-usual-length"
          onPress={() => {
            onUse(label);
          }}
        />
      ) : null}
    </View>
  );
};
