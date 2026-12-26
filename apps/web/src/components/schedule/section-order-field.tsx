import { sectionCode } from "@pcobooster/planning-center-models/chord-chart-lines";
import { playedSequence } from "@pcobooster/planning-center-models/practice";
import {
  isSameSectionOrder,
  ownSectionOrder,
} from "@pcobooster/planning-center-models/section-order";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { ChevronsUpDown } from "lucide-react";

import { SectionOrderEditor } from "@/components/songs/section-order-editor";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { useArrangementChart } from "@/hooks/use-arrangement-chart";
import { useDraftPopover } from "@/hooks/use-persist-on-close-popover";
import { placeLabels, sectionPlace } from "@/lib/section-places";
import type { SectionPlace } from "@/lib/section-places";

/**
 * The order the song's sections are played in on this plan, saved as its window closes. The
 * arrangement, and every other plan with it, keeps its own.
 */
export const SectionOrderField = ({
  item,
  onSave,
}: {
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
  return (
    <Field>
      <FieldLabel htmlFor={`pane-order-${item.id}`}>Order</FieldLabel>
      <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
        <ResponsivePopoverTrigger
          render={
            <Button
              id={`pane-order-${item.id}`}
              type="button"
              variant="input"
              className="w-full justify-between"
              aria-label={`Order: ${played.length === 0 ? "none" : played.join(", ")}`}
            />
          }
        >
          <span className="min-w-0 truncate">
            {played.length === 0 ? "None" : played.map(sectionCode).join("  ")}
          </span>
          <ChevronsUpDown className="text-muted-foreground" aria-hidden />
        </ResponsivePopoverTrigger>
        <ResponsivePopoverContent
          ref={contentRef}
          title="Order on this plan"
          showTitle
          align="start"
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
    </Field>
  );
};
