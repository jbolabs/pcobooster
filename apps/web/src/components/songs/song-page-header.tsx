import { planningCenterSongUrl } from "@pcobooster/planning-center-models/song-detail";
import type { ReactNode } from "react";

import { OpenInPlanningCenter } from "@/components/open-in-planning-center";
import { PageTitle } from "@/components/page-title";
import { Skeleton } from "@/components/ui/skeleton";

export const SongPageHeaderSkeleton = () => (
  <div className="flex min-w-0 flex-col gap-2">
    <Skeleton variant="control" className="h-6 w-56 md:h-7" />
    <Skeleton variant="text" className="h-3.5 w-64 max-w-full" />
  </div>
);

/** The song's name and credits, its main action, and Planning Center one click away. */
export const SongPageHeader = ({
  songId,
  title,
  credits,
  action = null,
}: {
  songId: string;
  /** Null until a read names the song. */
  title: string | null;
  /** Writers, "CCLI 6605236", and the copyright, on two lines at most. */
  credits: readonly string[];
  /** The page's main action, shown beside the Planning Center link. */
  action?: ReactNode;
}) => (
  <header className="flex min-w-0 shrink-0 items-start justify-between gap-3">
    {title === null ? (
      <SongPageHeaderSkeleton />
    ) : (
      <div className="min-w-0">
        <PageTitle>{title}</PageTitle>
        {credits.length === 0 ? null : (
          <p className="text-muted-foreground text-sm wrap-break-word">
            {credits.map((part, index) => (
              // `songCreditParts` drops repeats, so each part's text is its key.
              <span key={part}>
                {index > 0 ? " · " : null}
                {/* Writers and copyright wrap; a CCLI number stays whole. */}
                <span
                  className={
                    part.startsWith("CCLI ") ? "whitespace-nowrap" : undefined
                  }
                >
                  {part}
                </span>
              </span>
            ))}
          </p>
        )}
      </div>
    )}
    <div className="flex shrink-0 items-center gap-2">
      {action}
      <OpenInPlanningCenter href={planningCenterSongUrl(songId)} />
    </div>
  </header>
);
