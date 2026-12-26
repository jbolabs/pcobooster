import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import { ListMusic } from "lucide-react";

import { EditSequence } from "@/components/songs/edit-sequence";
import { SectionCard } from "@/components/songs/song-card";
import { Badge } from "@/components/ui/badge";
import { useSaveArrangementDetails } from "@/hooks/use-chord-chart-song";

/** The arrangement's sections in order. None takes no room. */
export const SequenceCard = ({
  songId,
  arrangement,
  canEdit,
}: {
  songId: string;
  arrangement: ChordChartArrangement;
  canEdit: boolean;
}) => {
  const {
    shown: { sequence },
    save,
  } = useSaveArrangementDetails(songId, arrangement);
  if (sequence.length === 0) {
    return null;
  }
  return (
    <SectionCard
      label="Sequence"
      icon={ListMusic}
      action={
        canEdit ? (
          <EditSequence
            sequence={sequence}
            chart={arrangement.chordChart}
            onSave={(next) => {
              save({ sequence: next });
            }}
          />
        ) : undefined
      }
    >
      <ol className="flex flex-wrap gap-1 px-3.5 py-3">
        {sequence.map((section, index) => (
          // Sections repeat ("C" three times), so the position names each.
          // oxlint-disable-next-line react/no-array-index-key, react-doctor/no-array-index-as-key -- the sequence is fixed and positional
          <li key={`${index}-${section}`}>
            <Badge variant="secondary">{section}</Badge>
          </li>
        ))}
      </ol>
    </SectionCard>
  );
};
