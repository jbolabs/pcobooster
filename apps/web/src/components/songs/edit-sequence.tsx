import { SectionOrderEditor } from "@/components/songs/section-order-editor";
import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { useOpenedFromMenu } from "@/hooks/use-opened-from-menu";
import type { OpenedFromMenu } from "@/hooks/use-opened-from-menu";
import { useDraftPopover } from "@/hooks/use-persist-on-close-popover";
import { placeLabels, sectionPlace } from "@/lib/section-places";
import type { SectionPlace } from "@/lib/section-places";

const isSameList = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length &&
  left.every((label, index) => label === right[index]);

/** Edits the arrangement's sequence, saved as it closes. Every plan without its own shows it. */
export const EditSequence = ({
  sequence,
  chart,
  onSave,
  fromMenu,
}: {
  sequence: readonly string[];
  chart: string;
  onSave: (sequence: string[]) => void;
  /** Absent when the card shows its own Edit button. */
  fromMenu?: OpenedFromMenu;
}) => {
  const { draft, setDraft, open, handleOpenChange, contentRef } =
    useDraftPopover<readonly SectionPlace[]>({
      value: sequence.map(sectionPlace),
      equals: (chosen) => isSameList(placeLabels(chosen), sequence),
      onPersist: (chosen) => {
        onSave(placeLabels(chosen));
      },
    });
  useOpenedFromMenu(fromMenu?.opener, handleOpenChange);
  return (
    <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
      {fromMenu === undefined ? (
        <ResponsivePopoverTrigger
          render={
            <Button variant="ghost" size="sm" aria-label="Edit sequence" />
          }
        >
          Edit
        </ResponsivePopoverTrigger>
      ) : null}
      <ResponsivePopoverContent
        ref={contentRef}
        title="Order on every plan"
        showTitle
        anchor={fromMenu?.anchor}
        finalFocus={fromMenu?.anchor}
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
