import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import { ListMusic, Plus } from "lucide-react";

import { SectionOrderEditor } from "@/components/songs/section-order-editor";
import { SectionCard } from "@/components/songs/song-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { useSaveArrangementDetails } from "@/hooks/use-chord-chart-song";
import { useDraftPopover } from "@/hooks/use-persist-on-close-popover";
import { placeLabels, sectionPlace } from "@/lib/section-places";
import type { SectionPlace } from "@/lib/section-places";

const isSameList = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length &&
  left.every((label, index) => label === right[index]);

/** Edits the arrangement's sequence, saved as it closes. Every plan without its own shows it. */
const EditSequence = ({
  sequence,
  chart,
  onSave,
}: {
  sequence: readonly string[];
  chart: string;
  onSave: (sequence: string[]) => void;
}) => {
  const { draft, setDraft, open, handleOpenChange, contentRef } =
    useDraftPopover<readonly SectionPlace[]>({
      value: sequence.map(sectionPlace),
      equals: (chosen) => isSameList(placeLabels(chosen), sequence),
      onPersist: (chosen) => {
        onSave(placeLabels(chosen));
      },
    });
  const isEmpty = sequence.length === 0;
  return (
    <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
      <ResponsivePopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={isEmpty ? "Add sequence" : "Edit sequence"}
          />
        }
      >
        {isEmpty ? <Plus aria-hidden data-icon="inline-start" /> : null}
        {isEmpty ? "Add" : "Edit"}
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        ref={contentRef}
        title="Order on every plan"
        showTitle
        align="end"
        className="w-80"
      >
        <SectionOrderEditor
          title="Order on every plan"
          draft={draft}
          setDraft={setDraft}
          usual={sequence}
          chart={chart}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};

/** The arrangement's sections in order. None takes no room, unless the person can add some. */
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
  if (sequence.length === 0 && !canEdit) {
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
      {sequence.length === 0 ? (
        <p className="text-muted-foreground px-3.5 py-3 text-sm">No sequence</p>
      ) : (
        <ol className="flex flex-wrap gap-1 px-3.5 py-3">
          {sequence.map((section, index) => (
            // Sections repeat ("C" three times), so the position names each.
            // oxlint-disable-next-line react/no-array-index-key, react-doctor/no-array-index-as-key -- the sequence is fixed and positional
            <li key={`${index}-${section}`}>
              <Badge variant="secondary">{section}</Badge>
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  );
};
