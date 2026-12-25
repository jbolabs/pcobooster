import { HoverLabel } from "@/components/ui/hover-card";

/** Beside a song the church hasn't sung in the past year, which the team has to learn. */
export const NewSongMark = () => (
  <HoverLabel
    label="Not sung in the past year"
    trigger={
      <span className="text-muted-foreground pointer-events-auto relative shrink-0 text-xs font-normal" />
    }
  >
    New
  </HoverLabel>
);
