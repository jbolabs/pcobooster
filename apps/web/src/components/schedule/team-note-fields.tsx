import type { NoteCategory } from "@pcobooster/contracts/http/plan-items";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Plus } from "lucide-react";
import { useState } from "react";

import { NotSaved } from "@/components/schedule/not-saved";
import { TeamNotes } from "@/components/schedule/team-notes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useLastSongNotes } from "@/hooks/use-last-song-notes";
import type { LastSongNotes } from "@/hooks/use-last-song-notes";
import { useNoteCategories } from "@/hooks/use-note-categories";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { isOptimisticItemId } from "@/hooks/use-plan-tab-controller";
import type { RefusedText } from "@/hooks/use-refused-text";
import type { SetNoteInput } from "@/hooks/use-set-item-note";
import { isUpcoming } from "@/lib/schedule/upcoming";

/** What the teams were told last time, to read and to use again as it is. */
const LastNotes = ({
  last,
  onUse,
}: {
  last: LastSongNotes;
  onUse: () => void;
}) => {
  const day = formatCalendarDateLabel(
    last.sortDate,
    useOrganizationTimeZone(),
    "monthDay"
  );
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1 text-xs">
        <span className="text-muted-foreground">Notes from {day}</span>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-label={`Use the notes from ${day}`}
          onClick={onUse}
        >
          Use
        </Button>
      </div>
      <TeamNotes notes={last.notes} />
    </div>
  );
};

/**
 * Each team's note on an item, saved when its field is left. Only teams with a note show; the
 * rest are a menu away, so a church with a dozen categories doesn't get a dozen empty boxes.
 */
export const TeamNoteFields = ({
  item,
  serviceTypeId,
  planId,
  planDate,
  refused,
  onSetNote,
}: {
  item: PlanItem;
  serviceTypeId: string;
  planId: string;
  planDate: Date;
  refused: RefusedText;
  /** Rejects when Planning Center refuses the note. */
  onSetNote: (input: SetNoteInput) => Promise<void>;
}) => {
  const notes = item.notes ?? [];
  const { data: categories = [] } = useNoteCategories(serviceTypeId);
  const [openedId, setOpenedId] = useState<string | null>(null);

  const contentOf = ({ name }: NoteCategory) =>
    notes.find((note) => note.category === name)?.content ?? "";
  const refusedTextOf = (category: NoteCategory) =>
    refused.textOf(item.id, category.id, contentOf(category));
  const isShown = (category: NoteCategory) =>
    contentOf(category) !== "" ||
    category.id === openedId ||
    refusedTextOf(category) !== undefined;
  const shown = categories.filter(isShown);
  // Only a song nobody has written for yet, on a plan still ahead.
  const isBlank =
    categories.length > 0 &&
    notes.length === 0 &&
    !isOptimisticItemId(item.id) &&
    isUpcoming(planDate.toISOString());
  const last = useLastSongNotes(
    isBlank ? (item.song?.id ?? null) : null,
    { serviceTypeId, planId, planDate },
    categories
  );
  const addable = categories.filter((category) => !isShown(category));

  const save = async (category: NoteCategory, content: string) => {
    await refused.save(item.id, category.id, content, async () => {
      if (content !== contentOf(category)) {
        await onSetNote({ itemId: item.id, category, content });
      }
    });
  };

  const copyNotes = ({ notes: lastNotes }: LastSongNotes) => {
    const contents = new Map(
      lastNotes.map((note) => [note.category, note.content])
    );
    for (const category of categories) {
      const content = contents.get(category.name);
      if (content !== undefined) {
        void save(category, content);
      }
    }
  };

  if (categories.length === 0) {
    return <TeamNotes notes={notes} />;
  }
  return (
    <div className="flex flex-col gap-3">
      {shown.map((category) => {
        const content = contentOf(category);
        const fieldId = `note-${item.id}-${category.id}`;
        const refusedText = refusedTextOf(category);
        const text = refusedText ?? content;
        const invalid = refusedText === undefined ? undefined : true;
        return (
          <Field key={category.id} data-invalid={invalid}>
            <FieldLabel htmlFor={fieldId}>{category.name}</FieldLabel>
            <Textarea
              id={fieldId}
              className="min-h-0"
              rows={1}
              autoFocus={category.id === openedId && content === ""}
              // Remounts when the note changes elsewhere, so the field shows it.
              key={text}
              defaultValue={text}
              aria-invalid={invalid}
              onBlur={(event) => {
                if (category.id === openedId) {
                  setOpenedId(null);
                }
                void save(category, event.currentTarget.value.trim());
              }}
            />
            <NotSaved
              text={refusedText}
              onRetry={(retried) => {
                void save(category, retried);
              }}
            />
          </Field>
        );
      })}
      {last === null || shown.length > 0 ? null : (
        <LastNotes
          last={last}
          onUse={() => {
            copyNotes(last);
          }}
        />
      )}
      {addable.length === 0 ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="self-start"
              />
            }
          >
            <Plus data-icon="inline-start" />
            Note for a team
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="max-h-96 w-48"
            // Focus goes to the new field, not back to the button.
            finalFocus={false}
          >
            {addable.map((category) => (
              <DropdownMenuItem
                key={category.id}
                onClick={() => {
                  setOpenedId(category.id);
                }}
              >
                {category.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
};
