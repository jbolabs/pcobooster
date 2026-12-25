import { HoverLabel } from "@/components/ui/hover-card";

/** Beside a song the church has never sung, which the team has to learn. */
export const NewSongMark = () => (
  <HoverLabel
    label="Never sung here"
    trigger={
      <span className="text-muted-foreground pointer-events-auto relative shrink-0 text-xs font-normal" />
    }
  >
    New
  </HoverLabel>
);
