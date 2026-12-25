import { rehearseReasons } from "@pcobooster/planning-center-models/rehearse-first";
import type { Rehearsal } from "@pcobooster/planning-center-models/rehearse-first";
import { newToEverySongLabel } from "@pcobooster/planning-center-models/song-newcomers";
import { Drum } from "lucide-react";

import {
  NewToEverySongMark,
  SongNewcomersMark,
} from "@/components/songs/song-newcomers-mark";
import {
  Panel,
  PanelBody,
  PanelHeading,
  PanelSection,
} from "@/components/ui/panel";

/** Songs with why each needs the time, and who needs it for all of them. On paper, which goes to other people, nothing names who. */
export const RehearseList = ({
  rehearsal: { songs, newToEverySong },
  surface,
}: {
  rehearsal: Rehearsal;
  surface: "screen" | "paper";
}) => (
  <ol className="flex flex-col gap-2 text-sm">
    {songs.map((song) => {
      const { id, title, key, newcomers, notes } = song;
      return (
        <li key={id} className="break-inside-avoid">
          <p>
            <span className="font-medium">{title}</span>
            {key === null ? null : (
              <span className="ml-2 font-semibold">{key}</span>
            )}
          </p>
          {surface === "screen" && newcomers !== null ? (
            <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
              <SongNewcomersMark title={title} newcomers={newcomers} />
              {notes.map((note) => (
                <span key={note}>{note}</span>
              ))}
            </p>
          ) : (
            <p className="text-muted-foreground text-xs">
              {rehearseReasons(song)}
            </p>
          )}
        </li>
      );
    })}
    {newToEverySong.length === 0 ? null : (
      <li className="text-muted-foreground flex text-xs">
        {surface === "screen" ? (
          <NewToEverySongMark people={newToEverySong} />
        ) : (
          newToEverySongLabel(newToEverySong.length)
        )}
      </li>
    )}
  </ol>
);

export const RehearsePanel = ({
  rehearsal,
}: {
  rehearsal: Rehearsal | null;
}) =>
  rehearsal === null ? null : (
    <Panel>
      <PanelHeading icon={<Drum />} title="Rehearse first" />
      <PanelBody>
        <PanelSection>
          <RehearseList rehearsal={rehearsal} surface="screen" />
        </PanelSection>
      </PanelBody>
    </Panel>
  );
