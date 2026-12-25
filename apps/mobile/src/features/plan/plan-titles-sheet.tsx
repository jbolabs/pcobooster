import {
  PLAN_TITLE_MAX_LENGTH,
  SERIES_TITLE_MAX_LENGTH,
} from "@pcobooster/contracts/http/catalog";
import {
  planTitlesEdit,
  planTitlesOf,
} from "@pcobooster/planning-center-models/plan-titles";
import type { PlanTitlesEdit } from "@pcobooster/planning-center-models/plan-titles";
import type { Plan } from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { TextInput } from "react-native";

import { failureMessage, useProductClient } from "../../app-shell/queries";
import { colors } from "../../design/colors";
import { useToasts } from "../../lib/toasts";
import { EditorSection, EditorSheet } from "./editor-sheet";
import { planTitlesMutation } from "./plan-titles";
import type { PlanIds } from "./reads";

const inputStyle = { color: colors.ink, fontSize: 17, minHeight: 36 } as const;

/** Saves titles, offering the same edit again when it fails. */
const useSavePlanTitles = (ids: PlanIds) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const toasts = useToasts();
  const { mutateAsync } = useMutation(planTitlesMutation(context, cache, ids));
  const save = async (edit: PlanTitlesEdit): Promise<void> => {
    try {
      await mutateAsync(edit);
    } catch (error) {
      toasts.showError("Couldn’t save the title.", {
        detail:
          error instanceof Error
            ? failureMessage(error)
            : "Something went wrong.",
        action: {
          title: "Try again",
          perform: () => {
            void save(edit);
          },
        },
      });
    }
  };
  return save;
};

/** A plan's title and series, saved as the sheet closes. */
export const PlanTitlesSheet = ({
  ids,
  plan,
  onClose,
}: {
  ids: PlanIds;
  plan: Plan;
  onClose: () => void;
}) => {
  const save = useSavePlanTitles(ids);
  const [form, setForm] = useState(() => {
    const titles = planTitlesOf(plan);
    return { saved: titles, draft: titles };
  });
  const { saved, draft } = form;
  const close = () => {
    const edit = planTitlesEdit(saved, draft);
    if (edit !== null) {
      void save(edit);
    }
    onClose();
  };
  return (
    <EditorSheet title="Plan title" onClose={close}>
      <EditorSection title="Title">
        <TextInput
          accessibilityLabel="Title"
          testID="plan-title-field"
          autoFocus
          maxLength={PLAN_TITLE_MAX_LENGTH}
          returnKeyType="done"
          style={inputStyle}
          value={draft.title}
          onChangeText={(title) => {
            setForm({ saved, draft: { ...draft, title } });
          }}
          onSubmitEditing={close}
        />
      </EditorSection>
      <EditorSection title="Series">
        <TextInput
          accessibilityLabel="Series"
          testID="plan-series-field"
          maxLength={SERIES_TITLE_MAX_LENGTH}
          returnKeyType="done"
          style={inputStyle}
          value={draft.seriesTitle}
          onChangeText={(seriesTitle) => {
            setForm({ saved, draft: { ...draft, seriesTitle } });
          }}
          onSubmitEditing={close}
        />
      </EditorSection>
    </EditorSheet>
  );
};
