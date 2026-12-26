import type {
  ChordChartArrangement,
  ChordChartSong,
} from "@pcobooster/contracts/http/chord-charts";
import {
  songNotes,
  withoutEmoji,
} from "@pcobooster/planning-center-models/song-detail";
import type { SongNote } from "@pcobooster/planning-center-models/song-detail";
import { NotebookText, Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { SectionCard } from "@/components/songs/song-card";
import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Textarea } from "@/components/ui/textarea";
import { useSaveArrangementDetails } from "@/hooks/use-chord-chart-song";
import { useDraftPopover } from "@/hooks/use-persist-on-close-popover";

/** Reports whether `text` runs past its clamp, now and whenever its size changes. */
const observeOverflow = (
  text: HTMLElement,
  onOverflow: (overflows: boolean) => void
): (() => void) => {
  const observer = new ResizeObserver(() => {
    onOverflow(text.scrollHeight > text.clientHeight + 1);
  });
  observer.observe(text);
  return () => {
    observer.disconnect();
  };
};

/** A note clamped to four lines, with "More" when it runs longer. */
const NoteText = ({ note }: { note: SongNote }) => {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  // Measured again whenever the width changes, such as a phone turning.
  useLayoutEffect(() => {
    const text = textRef.current;
    return text === null || expanded
      ? undefined
      : observeOverflow(text, setOverflows);
  }, [expanded]);
  return (
    <div className="flex flex-col items-start px-3.5 py-3">
      <p
        ref={textRef}
        className={
          expanded
            ? "text-sm wrap-anywhere whitespace-pre-wrap"
            : "line-clamp-4 text-sm wrap-anywhere whitespace-pre-wrap"
        }
      >
        {note.text}
      </p>
      {overflows || expanded ? (
        <Button
          variant="link"
          size="xs"
          className="-ml-2.5"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded((current) => !current);
          }}
        >
          {expanded ? "Less" : "More"}
        </Button>
      ) : null}
    </div>
  );
};

/** Edits the arrangement's notes, saved as it closes. */
const EditNotes = ({
  notes,
  onSave,
}: {
  notes: string;
  onSave: (notes: string) => void;
}) => {
  const { draft, setDraft, open, handleOpenChange, contentRef } =
    useDraftPopover({
      value: notes,
      onPersist: (typed) => {
        const text = withoutEmoji(typed).trim();
        if (text !== typed.trim()) {
          toast.info(
            "Planning Center can’t keep emoji, so they were left out."
          );
        }
        if (text !== notes) {
          onSave(text);
        }
      },
    });
  return (
    <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
      <ResponsivePopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={notes === "" ? "Add notes" : "Edit notes"}
          />
        }
      >
        {notes === "" ? <Plus aria-hidden data-icon="inline-start" /> : null}
        {notes === "" ? "Add" : "Edit"}
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        ref={contentRef}
        title="Arrangement notes"
        align="end"
        className="w-80"
      >
        <div className="p-2 max-md:px-3 max-md:pb-4">
          <Textarea
            aria-label="Arrangement notes"
            className="max-h-80 min-h-32 overscroll-contain"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
          />
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};

/**
 * The arrangement's notes (band directions), then the song's. None takes no room, unless the
 * person can write some.
 */
export const NoteCards = ({
  arrangement,
  song,
  canEdit,
}: {
  arrangement: ChordChartArrangement;
  song: ChordChartSong;
  canEdit: boolean;
}) => {
  const { shown, save } = useSaveArrangementDetails(song.id, arrangement);
  const notes = songNotes(shown, song);
  const edit = canEdit ? (
    <EditNotes
      notes={shown.notes?.trim() ?? ""}
      onSave={(text) => {
        save({ notes: text });
      }}
    />
  ) : undefined;
  return (
    <>
      {canEdit && notes[0]?.source !== "Arrangement" ? (
        <SectionCard
          label="Arrangement notes"
          icon={NotebookText}
          action={edit}
        >
          <p className="text-muted-foreground px-3.5 py-3 text-sm">No notes</p>
        </SectionCard>
      ) : null}
      {notes.map((note) => (
        // Keyed by the text too, so new text is measured afresh.
        <SectionCard
          key={`${note.source}-${note.text}`}
          label={`${note.source} notes`}
          icon={NotebookText}
          action={note.source === "Arrangement" ? edit : undefined}
        >
          <NoteText note={note} />
        </SectionCard>
      ))}
    </>
  );
};
