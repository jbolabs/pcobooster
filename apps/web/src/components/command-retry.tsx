import { RefreshCw } from "@pcobooster/ui/icons";

import { CommandItem } from "@/components/ui/command";
import type { LoadFailure } from "@/lib/load-failure";

/** In a search list, says that a search failed. Enter or a click tries it again. */
export const CommandRetry = ({
  value,
  label,
  failure,
}: {
  value: string;
  label: string;
  failure: LoadFailure;
}) => (
  <CommandItem
    value={value}
    disabled={failure.retrying}
    onSelect={failure.handleRetry}
  >
    <RefreshCw aria-hidden />
    <span className="min-w-0 flex-1 truncate">{label}</span>
    <span
      data-slot="command-shortcut"
      className="text-muted-foreground shrink-0 text-xs font-normal"
    >
      {failure.retrying ? "Trying again…" : "Try again"}
    </span>
  </CommandItem>
);
