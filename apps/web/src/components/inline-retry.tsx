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
  <output className="text-muted-foreground flex flex-wrap items-center gap-x-1 text-sm">
    {label}
    <Button
      type="button"
      variant="link"
      size="xs"
      disabled={failure.retrying}
      onClick={failure.handleRetry}
    >
      {failure.retrying ? "Trying again…" : "Try again"}
    </Button>
  </output>
);
