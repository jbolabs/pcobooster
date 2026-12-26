import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import type {
  SongPageSearch,
  SongPageSelection,
} from "@pcobooster/planning-center-models/song-detail";

import {
  ArrangementPicker,
  KeyTabs,
} from "@/components/songs/song-arrangement-controls";
import { useNamedArrangement } from "@/hooks/use-named-arrangement";

/** Picks the song page's arrangement and key. */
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
  const { shown } = useNamedArrangement(songId, arrangement);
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
    </>
  );
};
