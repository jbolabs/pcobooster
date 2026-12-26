import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";

import {
  useRenameKey,
  useSaveArrangementDetails,
} from "@/hooks/use-chord-chart-song";

/** The arrangement with names still being saved, and the saves themselves. */
export const useNamedArrangement = (
  songId: string,
  arrangement: ChordChartArrangement
) => {
  const { shown, save } = useSaveArrangementDetails(songId, arrangement);
  const { rename, saving } = useRenameKey(songId, arrangement.id);
  return {
    shown: {
      ...shown,
      keys: arrangement.keys.map((key) =>
        key.id === saving?.keyId
          ? { ...key, name: saving.name || (key.startingKey ?? "") }
          : key
      ),
    },
    save,
    renameKey: rename,
  };
};
