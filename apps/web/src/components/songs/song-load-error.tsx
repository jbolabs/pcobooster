import { failureMessage } from "@pcobooster/client/product-client";

import { LoadErrorPage } from "@/components/load-error";
import { PageShell } from "@/components/page-shell";
import { ParentLink } from "@/components/parent-link";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { chordChartLoadFailure } from "@/hooks/use-chord-chart-song";

export const BackToSongs = () => (
  <Button
    variant="outline"
    nativeButton={false}
    render={<ParentLink to="/songs" />}
  >
    Back to Songs
  </Button>
);

/** Says why a song didn't open, and offers what would help. */
export const SongLoadError = ({
  error,
  retrying,
  onRetry,
}: {
  error: Error;
  retrying: boolean;
  onRetry: () => void;
}) => {
  const failure = chordChartLoadFailure(error);
  if (failure === "failed") {
    return (
      <PageShell layout="center">
        <LoadErrorPage
          title="Couldn’t load this song"
          error={error}
          retrying={retrying}
          onRetry={onRetry}
          action={<BackToSongs />}
        />
      </PageShell>
    );
  }
  const missing = failure === "not-found";
  return (
    <PageShell layout="center">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1>{missing ? "Song not found" : "You can’t open this song"}</h1>
          </EmptyTitle>
          <EmptyDescription>
            {missing
              ? "Planning Center has no song at this link. It may have been deleted, or it belongs to another organization."
              : failureMessage(
                  error,
                  "Your Planning Center account can’t view songs in Services."
                )}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <BackToSongs />
        </EmptyContent>
      </Empty>
    </PageShell>
  );
};
