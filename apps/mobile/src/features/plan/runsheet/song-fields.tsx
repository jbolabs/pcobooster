import { Host, VStack } from "@expo/ui/swift-ui";
import { tint } from "@expo/ui/swift-ui/modifiers";
import { pickKeyId } from "@pcobooster/planning-center-models/plan-item-draft";
import type { DraftState } from "@pcobooster/planning-center-models/plan-item-draft";
import type { SongOptionSet } from "@pcobooster/planning-center-models/types";

import { MenuRow } from "../../../components/menu-row";
import { resolvedTokenColor, useColorVariant } from "../../../design/colors";
import { Spacing } from "../../../design/metrics";

type SongPick = Pick<DraftState, "arrangementId" | "keyId">;

export const SongFields = ({
  draft,
  options,
  canEdit,
  onChange,
}: {
  draft: SongPick;
  options: SongOptionSet;
  canEdit: boolean;
  onChange: (patch: Partial<SongPick>) => void;
}) => {
  const variant = useColorVariant();
  const arrangement = options.arrangements.find(
    (value) => value.id === draft.arrangementId
  );
  return (
    <Host matchContents={{ vertical: true }} style={{ width: "100%" }}>
      <VStack
        modifiers={[tint(resolvedTokenColor("ink", variant))]}
        spacing={Spacing.md}
      >
        <MenuRow
          label="Arrangement"
          isDisabled={!canEdit}
          onSelect={(arrangementId) => {
            const chosen = options.arrangements.find(
              (value) => value.id === arrangementId
            );
            onChange({
              arrangementId,
              keyId:
                chosen === undefined
                  ? ""
                  : pickKeyId(chosen, draft.keyId, options.suggestedKeyId),
            });
          }}
          options={[
            { value: "", title: "None" },
            ...options.arrangements.map(({ id, name, archived }) => ({
              value: id,
              title: archived ? `${name} (archived)` : name,
            })),
          ]}
          selection={draft.arrangementId}
          testID="plan-item-arrangement"
        />
        <MenuRow
          label="Key"
          isDisabled={!canEdit || arrangement === undefined}
          onSelect={(keyId) => {
            onChange({ keyId });
          }}
          options={[
            { value: "", title: "No key" },
            ...(arrangement?.keys ?? []).map((key) => ({
              value: key.id,
              title: `${key.startingKey ?? key.name}${
                key.endingKey === null ? "" : ` to ${key.endingKey}`
              }`,
            })),
          ]}
          selection={draft.keyId}
          testID="plan-item-key"
        />
      </VStack>
    </Host>
  );
};
