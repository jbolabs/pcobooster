import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { cn } from "@/lib/utils";

/**
 * A song's name that opens its song page on the arrangement and key given, or plain text while the
 * Songs pages are off. Every place that names a library song links through this.
 */
export const SongLink = ({
  songId,
  arrangementId,
  keyId,
  wholeRow = false,
  children,
}: {
  songId: string;
  arrangementId: string | null;
  /** The key the plan plays it in, so nobody learns another. */
  keyId: string | null;
  /** The nearest `relative` ancestor opens the song too, so a thumb has more than the text. */
  wholeRow?: boolean;
  children: ReactNode;
}): ReactNode => {
  const songsEnabled = useFeatureEnabled("chordCharts");
  if (!songsEnabled) {
    return children;
  }
  return (
    <Link
      to="/songs/$songId"
      params={{ songId }}
      search={{
        arrangement: arrangementId ?? undefined,
        key: keyId ?? undefined,
      }}
      className={cn(
        "underline-offset-4 hover:underline",
        wholeRow && "after:absolute after:inset-0"
      )}
    >
      {children}
    </Link>
  );
};
