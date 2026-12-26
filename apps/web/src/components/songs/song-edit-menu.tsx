import type {
  ChordChartArrangement,
  ChordChartSong,
  SongDetailsInput,
} from "@pcobooster/contracts/http/chord-charts";
import type {
  SongPageSearch,
  SongPageSelection,
} from "@pcobooster/planning-center-models/song-detail";
import type { KeyOption } from "@pcobooster/planning-center-models/types";
import { useRef } from "react";
import type { RefObject } from "react";

import { AddKeyPopover } from "@/components/songs/add-key-popover";
import { ArrangementNamesEditor } from "@/components/songs/arrangement-names-editor";
import { EditNotes } from "@/components/songs/edit-notes";
import { EditSequence } from "@/components/songs/edit-sequence";
import { SongDetailsEditor } from "@/components/songs/song-details-editor";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useNamedArrangement } from "@/hooks/use-named-arrangement";
import type { PopoverOpener } from "@/hooks/use-opened-from-menu";

type OpenerRef = RefObject<PopoverOpener | null>;

const OpenerItem = ({
  opener,
  children,
}: {
  opener: OpenerRef;
  children: string;
}) => (
  <DropdownMenuItem
    onClick={() => {
      opener.current?.open();
    }}
  >
    {children}
  </DropdownMenuItem>
);

interface ArrangementOpeners {
  readonly names: OpenerRef;
  readonly key: OpenerRef;
  readonly sequence: OpenerRef;
  readonly notes: OpenerRef;
}

/** What the Edit menu opens for the arrangement shown. */
const ArrangementEditors = ({
  songId,
  arrangement,
  chartKey,
  openers,
  anchor,
  onShow,
}: {
  songId: string;
  arrangement: ChordChartArrangement;
  chartKey: KeyOption | null;
  openers: ArrangementOpeners;
  anchor: RefObject<HTMLElement | null>;
  onShow: (search: SongPageSearch) => void;
}) => {
  const { shown, save, renameKey } = useNamedArrangement(songId, arrangement);
  return (
    <>
      <ArrangementNamesEditor
        opener={openers.names}
        anchor={anchor}
        arrangementName={shown.name}
        chartKey={
          shown.keys.length < 2
            ? null
            : (shown.keys.find(({ id }) => id === chartKey?.id) ?? null)
        }
        onRenameArrangement={(name) => {
          save({ name });
        }}
        onRenameKey={renameKey}
      />
      <AddKeyPopover
        opener={openers.key}
        anchor={anchor}
        songId={songId}
        arrangement={arrangement}
        onAdded={(added) => {
          onShow({ arrangement: arrangement.id, key: added.id });
        }}
      />
      <EditSequence
        fromMenu={{ opener: openers.sequence, anchor }}
        sequence={shown.sequence}
        chart={arrangement.chordChart}
        onSave={(sequence) => {
          save({ sequence });
        }}
      />
      <EditNotes
        fromMenu={{ opener: openers.notes, anchor }}
        notes={shown.notes?.trim() ?? ""}
        onSave={(notes) => {
          save({ notes });
        }}
      />
    </>
  );
};

/**
 * Everything about a song that is changed rarely, behind one button. A sequence and notes are
 * only added from here: once there, their cards edit them.
 */
export const SongEditMenu = ({
  song,
  selection,
  onSaveDetails,
  onShow,
}: {
  song: ChordChartSong;
  /** Null until the song's arrangements load. */
  selection: SongPageSelection<ChordChartArrangement> | null;
  onSaveDetails: (change: Omit<SongDetailsInput, "songId">) => void;
  onShow: (search: SongPageSearch) => void;
}) => {
  const picked = selection?.arrangement ?? null;
  // Planning Center keeps archived arrangements as they are.
  const arrangement = picked?.archived === true ? null : picked;
  const button = useRef<HTMLButtonElement>(null);
  const details = useRef<PopoverOpener>(null);
  const names = useRef<PopoverOpener>(null);
  const key = useRef<PopoverOpener>(null);
  const sequence = useRef<PopoverOpener>(null);
  const notes = useRef<PopoverOpener>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={button}
          render={<Button variant="outline" size="sm" />}
        >
          Edit
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <OpenerItem opener={details}>Title and credits</OpenerItem>
          {arrangement === null ? null : (
            <>
              <OpenerItem opener={names}>
                {arrangement.keys.length < 2
                  ? "Arrangement name"
                  : "Arrangement and key names"}
              </OpenerItem>
              <OpenerItem opener={key}>Add key</OpenerItem>
              {arrangement.sequence.length === 0 ? (
                <OpenerItem opener={sequence}>Add sequence</OpenerItem>
              ) : null}
              {(arrangement.notes ?? "").trim() === "" ? (
                <OpenerItem opener={notes}>Add notes</OpenerItem>
              ) : null}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <SongDetailsEditor
        opener={details}
        anchor={button}
        song={song}
        onSave={onSaveDetails}
      />
      {arrangement === null ? null : (
        <ArrangementEditors
          key={arrangement.id}
          songId={song.id}
          arrangement={arrangement}
          chartKey={selection?.key ?? null}
          openers={{ names, key, sequence, notes }}
          anchor={button}
          onShow={onShow}
        />
      )}
    </>
  );
};
