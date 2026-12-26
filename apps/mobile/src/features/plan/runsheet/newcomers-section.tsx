import type { SongNewcomers } from "@pcobooster/planning-center-models/song-newcomers";

import { EditorSection } from "../editor-sheet";
import { NewcomerNames } from "../newcomer-names";

/** Who of its players a song is new to. Absent when it is new to none. */
export const NewcomersSection = ({
  newcomers,
}: {
  newcomers: SongNewcomers | undefined;
}) =>
  newcomers === undefined ? null : (
    <EditorSection
      title={`New to ${newcomers.people.length} of ${newcomers.total}`}
    >
      <NewcomerNames people={newcomers.people} />
    </EditorSection>
  );
