import { Button } from "@/components/ui/button";
import type { LoadFailure } from "@/lib/load-failure";

/** Inside a panel, says which part didn't load, with the way to try it again beside it. */
export const InlineRetry = ({
  label,
  failure,
}: {
  label: string;
  failure: LoadFailure;
}) => (
  <output className="text-muted-foreground flex flex-wrap items-center gap-x-3 text-sm">
    {label}
    {/* The link’s own padding hangs outside, so it lines up with the text when it wraps. */}
    <Button
      type="button"
      variant="link"
      size="xs"
      className="-mx-2.5 pointer-coarse:-mx-3"
      disabled={failure.retrying}
      onClick={failure.handleRetry}
    >
      {failure.retrying ? "Trying again…" : "Try again"}
    </Button>
  </output>
);
