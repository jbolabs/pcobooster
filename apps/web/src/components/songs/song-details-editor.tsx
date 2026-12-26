import {
  SONG_CREDIT_MAX_LENGTH,
  SONG_TITLE_MAX_LENGTH,
} from "@pcobooster/contracts/http/chord-charts";
import type {
  ChordChartSong,
  SongDetailsInput,
} from "@pcobooster/contracts/http/chord-charts";
import { songDetailsEdit } from "@pcobooster/planning-center-models/song-detail";
import { Pencil } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { usePersistOnClosePopover } from "@/hooks/use-persist-on-close-popover";

const FIELDS = [
  { name: "title", label: "Title", maxLength: SONG_TITLE_MAX_LENGTH },
  { name: "author", label: "Author", maxLength: SONG_CREDIT_MAX_LENGTH },
  { name: "copyright", label: "Copyright", maxLength: SONG_CREDIT_MAX_LENGTH },
] as const;

/** Edits a song's title and credits, saved as it closes. */
export const SongDetailsEditor = ({
  song,
  onSave,
}: {
  song: ChordChartSong;
  onSave: (change: Omit<SongDetailsInput, "songId">) => void;
}) => {
  const id = useId();
  const saved = {
    title: song.title,
    author: song.author,
    copyright: song.copyright ?? "",
  };
  const [draft, setDraft] = useState(saved);
  const { open, handleOpenChange, contentRef } = usePersistOnClosePopover({
    onOpen: () => {
      setDraft(saved);
    },
    onClose: () => {
      const edit = songDetailsEdit(saved, draft);
      if (edit !== null) {
        onSave(edit);
      }
    },
    enterToClose: true,
  });
  return (
    <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
      <ResponsivePopoverTrigger
        render={
          <Button variant="outline" size="icon-sm" aria-label="Edit song" />
        }
      >
        <Pencil aria-hidden />
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        ref={contentRef}
        title="Song"
        align="end"
        className="w-80"
      >
        <div className="flex flex-col gap-3 p-4 max-md:px-3 max-md:pt-0 max-md:pb-3">
          {FIELDS.map(({ name, label, maxLength }) => (
            <Field key={name}>
              <FieldLabel htmlFor={`${id}-${name}`}>{label}</FieldLabel>
              <Input
                id={`${id}-${name}`}
                autoComplete="off"
                enterKeyHint="done"
                maxLength={maxLength}
                value={draft[name]}
                onChange={(event) => {
                  setDraft({ ...draft, [name]: event.target.value });
                }}
              />
            </Field>
          ))}
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
