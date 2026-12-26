import { withoutEmoji } from "@pcobooster/planning-center-models/song-detail";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { Textarea } from "@/components/ui/textarea";
import { useOpenedFromMenu } from "@/hooks/use-opened-from-menu";
import type { OpenedFromMenu } from "@/hooks/use-opened-from-menu";
import { useDraftPopover } from "@/hooks/use-persist-on-close-popover";

/** Edits the arrangement's notes, saved as it closes. */
export const EditNotes = ({
  notes,
  onSave,
  fromMenu,
}: {
  notes: string;
  onSave: (notes: string) => void;
  /** Absent when the card shows its own Edit button. */
  fromMenu?: OpenedFromMenu;
}) => {
  const { draft, setDraft, open, handleOpenChange, contentRef } =
    useDraftPopover({
      value: notes,
      onPersist: (typed) => {
        const text = withoutEmoji(typed).trim();
        if (text !== typed.trim()) {
          toast.info(
            "Planning Center can’t keep emoji, so they were left out."
          );
        }
        if (text !== notes) {
          onSave(text);
        }
      },
    });
  useOpenedFromMenu(fromMenu?.opener, handleOpenChange);
  return (
    <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
      {fromMenu === undefined ? (
        <ResponsivePopoverTrigger
          render={<Button variant="ghost" size="sm" aria-label="Edit notes" />}
        >
          Edit
        </ResponsivePopoverTrigger>
      ) : null}
      <ResponsivePopoverContent
        ref={contentRef}
        title="Arrangement notes"
        anchor={fromMenu?.anchor}
        finalFocus={fromMenu?.anchor}
        align="end"
        className="w-80"
      >
        <div className="p-2 max-md:px-3 max-md:pb-4">
          <Textarea
            aria-label="Arrangement notes"
            className="max-h-80 min-h-32 overscroll-contain"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
          />
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
