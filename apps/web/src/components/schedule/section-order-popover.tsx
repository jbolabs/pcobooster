import { playedSequence } from "@pcobooster/planning-center-models/practice";
import {
  isSameSectionOrder,
  ownSectionOrder,
} from "@pcobooster/planning-center-models/section-order";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { SectionOrderEditor } from "@/components/songs/section-order-editor";
import { Button } from "@/components/ui/button";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
} from "@/components/ui/responsive-popover";
import { useArrangementChart } from "@/hooks/use-arrangement-chart";
import { useOpenedFromMenu } from "@/hooks/use-opened-from-menu";
import type { OpenedFromMenu } from "@/hooks/use-opened-from-menu";
import { useDraftPopover } from "@/hooks/use-persist-on-close-popover";
import { placeLabels, sectionPlace } from "@/lib/section-places";
import type { SectionPlace } from "@/lib/section-places";

/**
 * The order the song's sections are played in on this plan, saved as its window closes. The
 * arrangement, and every other plan with it, keeps its own.
 */
export const SectionOrderPopover = ({
  item,
  onSave,
  opener,
  anchor,
}: OpenedFromMenu & {
  item: PlanItem;
  onSave: (order: readonly string[]) => void;
}) => {
  const played = playedSequence(item);
  const usual = item.arrangement?.sequence ?? [];
  const chart = useArrangementChart(item).arrangement?.chordChart ?? "";
  const { draft, setDraft, open, handleOpenChange, contentRef } =
    useDraftPopover<readonly SectionPlace[]>({
      value: played.map(sectionPlace),
      equals: (chosen) =>
        // Taking every section out isn't asking for the usual order.
        (chosen.length === 0 && usual.length > 0) ||
        isSameSectionOrder(placeLabels(chosen), played),
      onPersist: (chosen) => {
        onSave(ownSectionOrder(placeLabels(chosen), usual));
      },
    });
  useOpenedFromMenu(opener, handleOpenChange);
  return (
    <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
      <ResponsivePopoverContent
        ref={contentRef}
        title="Order on this plan"
        showTitle
        anchor={anchor}
        finalFocus={anchor}
        align="end"
        className="w-80"
      >
        <SectionOrderEditor
          title="Order on this plan"
          draft={draft}
          setDraft={setDraft}
          usual={usual}
          chart={chart}
        >
          {usual.length === 0 ||
          isSameSectionOrder(placeLabels(draft), usual) ? null : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="self-start"
              onClick={() => {
                setDraft(usual.map(sectionPlace));
              }}
            >
              Usual order
            </Button>
          )}
        </SectionOrderEditor>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
