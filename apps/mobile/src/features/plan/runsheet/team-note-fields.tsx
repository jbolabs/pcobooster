import type { NoteCategory } from "@pcobooster/contracts/http/plan-items";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useEffect, useRef, useState } from "react";
import { TextInput, View } from "react-native";

import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../../app-shell/visible-queries";
import { showActionSheet } from "../../../components/action-sheet";
import { PillButton } from "../../../components/pill-button";
import { AppText } from "../../../design/app-text";
import { colors } from "../../../design/colors";
import { playHaptic } from "../../../design/haptics";
import { useClock, useOrgTimeZone } from "../../../lib/environment";
import type { PlanContentWriter } from "../content-writes";
import { EditorSection } from "../editor-sheet";
import type { PlanIds } from "../reads";
import { LastNotes } from "./last-notes";
import { NoteDrafts } from "./note-drafts";
import { noteCategoriesRead } from "./reads";
import { useLastSongNotes } from "./use-last-song-notes";
import type { LastSongNotes } from "./use-last-song-notes";

const inputStyle = { color: colors.ink, fontSize: 17, minHeight: 32 } as const;
const NO_CATEGORIES: readonly NoteCategory[] = [];

const chooseTeam = (
  teams: readonly NoteCategory[],
  onChoose: (team: NoteCategory) => void
) => {
  showActionSheet(
    {
      title: "Note for a team",
      options: [...teams.map(({ name }) => name), "Cancel"],
      cancelButtonIndex: teams.length,
    },
    (index) => {
      const team = teams.at(index);
      if (team !== undefined && index < teams.length) {
        onChoose(team);
      }
    }
  );
};

/** Each team's note on an item. Teams without one are a tap away, not a row of empty fields. */
export const TeamNoteFields = ({
  item,
  ids,
  planDate,
  writer,
  canEdit,
}: {
  item: PlanItem;
  ids: PlanIds;
  planDate: Date;
  writer: PlanContentWriter;
  canEdit: boolean;
}) => {
  const initialItem = useRef(item);
  const drafts = useRef<NoteDrafts | null>(null);
  const context = useProductClient();
  const { data: categories = NO_CATEGORIES } = useQuery(
    noteCategoriesRead(context, ids.serviceTypeId)
  );
  const [texts, setTexts] = useState<Readonly<Record<string, string>>>(() =>
    Object.fromEntries(
      (item.notes ?? []).map(({ category, content }) => [category, content])
    )
  );
  const [added, setAdded] = useState<string | null>(null);

  useEffect(() => {
    const session = new NoteDrafts(initialItem.current);
    drafts.current = session;
    return () => {
      if (canEdit) {
        void session.commit(writer);
      }
    };
  }, [canEdit, writer]);

  const shown = Object.keys(texts);
  const timeZone = useOrgTimeZone();
  const isAhead =
    formatCalendarDayInTimeZone(planDate, timeZone) >=
    formatCalendarDayInTimeZone(useClock().now(), timeZone);
  // Only a song nobody has written for yet, on a plan still ahead.
  const isBlank =
    canEdit && isAhead && categories.length > 0 && shown.length === 0;
  const last = useLastSongNotes(
    isBlank ? (item.song?.id ?? null) : null,
    { ...ids, planDate },
    categories
  );
  const copyNotes = ({ notes }: LastSongNotes) => {
    const contents = new Map(
      notes.map(({ category, content }) => [category, content])
    );
    for (const category of categories) {
      const content = contents.get(category.name);
      if (content !== undefined) {
        drafts.current?.change(category, content);
      }
    }
    setTexts(Object.fromEntries(contents));
    playHaptic("selection");
    void drafts.current?.commit(writer);
  };
  const addable = canEdit
    ? categories.filter(({ name }) => !Object.hasOwn(texts, name))
    : NO_CATEGORIES;
  if (shown.length === 0 && addable.length === 0) {
    return null;
  }
  return (
    <EditorSection title="Team notes">
      {shown.map((name) => {
        const category = categories.find((team) => team.name === name);
        return (
          <View key={name} style={{ gap: 2 }}>
            <AppText font="meta" color={colors.inkSecondary}>
              {name}
            </AppText>
            <TextInput
              accessibilityLabel={`${name} note`}
              testID={`plan-item-note-${name}`}
              style={inputStyle}
              editable={canEdit && category !== undefined}
              multiline
              autoFocus={name === added}
              value={texts[name]}
              onChangeText={(text) => {
                setTexts({ ...texts, [name]: text });
                if (category !== undefined) {
                  drafts.current?.change(category, text);
                }
              }}
              onBlur={() => {
                void drafts.current?.commit(writer);
              }}
            />
          </View>
        );
      })}
      {last === null ? null : (
        <LastNotes
          last={last}
          onUse={() => {
            copyNotes(last);
          }}
        />
      )}
      {addable.length === 0 ? null : (
        <PillButton
          title="Note for a team"
          kind="secondary"
          testID="plan-item-note-add"
          onPress={() => {
            chooseTeam(addable, ({ name }) => {
              setAdded(name);
              setTexts((current) => ({ ...current, [name]: "" }));
            });
          }}
        />
      )}
    </EditorSection>
  );
};
