import type {
  ChordChartArrangement,
  ChordChartSong,
} from "@pcobooster/contracts/http/chord-charts";
import { songNotes } from "@pcobooster/planning-center-models/song-detail";
import type { SongNote } from "@pcobooster/planning-center-models/song-detail";
import { NotebookText } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

import { EditNotes } from "@/components/songs/edit-notes";
import { SectionCard } from "@/components/songs/song-card";
import { Button } from "@/components/ui/button";
import { useSaveArrangementDetails } from "@/hooks/use-chord-chart-song";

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

/**
 * The arrangement's notes (band directions), then the song's. None takes no room.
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
