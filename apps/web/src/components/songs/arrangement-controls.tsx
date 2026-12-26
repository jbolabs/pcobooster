import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import type {
  SongPageSearch,
  SongPageSelection,
} from "@pcobooster/planning-center-models/song-detail";

import { AddKeyButton } from "@/components/songs/add-key-button";
import { ArrangementNamesEditor } from "@/components/songs/arrangement-names-editor";
import {
  ArrangementPicker,
  KeyTabs,
} from "@/components/songs/song-arrangement-controls";
import {
  useRenameKey,
  useSaveArrangementDetails,
} from "@/hooks/use-chord-chart-song";

/** Picks the song page's arrangement and key, and names and adds them for people who may. */
export const ArrangementControls = ({
  songId,
  selection,
  arrangement,
  onShow,
  onCreate,
}: {
  songId: string;
  selection: SongPageSelection<ChordChartArrangement>;
  arrangement: ChordChartArrangement;
  onShow: (search: SongPageSearch) => void;
  /** Starts a new arrangement; absent for people who can't edit songs. */
  onCreate: (() => void) | undefined;
}) => {
  const details = useSaveArrangementDetails(songId, arrangement);
  const { rename, saving } = useRenameKey(songId, arrangement.id);
  const shown = {
    ...details.shown,
    keys: arrangement.keys.map((key) =>
      key.id === saving?.keyId
        ? { ...key, name: saving.name || (key.startingKey ?? "") }
        : key
    ),
  };
  const keyId = selection.key?.id ?? null;
  return (
    <>
      <ArrangementPicker
        arrangements={selection.arrangements.map((other) =>
          other.id === shown.id ? shown : other
        )}
        arrangement={shown}
        onShow={onShow}
        onCreate={onCreate}
      />
      <KeyTabs arrangement={shown} keyId={keyId} onShow={onShow} />
      {onCreate === undefined || arrangement.archived ? null : (
        <div className="flex items-center">
          <ArrangementNamesEditor
            key={`names-${arrangement.id}`}
            arrangementName={shown.name}
            chartKey={
              shown.keys.length < 2
                ? null
                : (shown.keys.find(({ id }) => id === keyId) ?? null)
            }
            onRenameArrangement={(name) => {
              details.save({ name });
            }}
            onRenameKey={rename}
          />
          <AddKeyButton
            key={`add-${arrangement.id}`}
            songId={songId}
            arrangement={arrangement}
            onAdded={(added) => {
              onShow({ arrangement: arrangement.id, key: added.id });
            }}
          />
        </div>
      )}
    </>
  );
};
