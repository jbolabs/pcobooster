import { failureMessage } from "@pcobooster/client/product-client";

import { LoadErrorPage } from "@/components/load-error";
import { NotFoundMessage } from "@/components/not-found-message";
import { PageShell } from "@/components/page-shell";
import { ParentLink } from "@/components/parent-link";
import { buttonVariants } from "@/components/ui/button-variants";
import { chordChartLoadFailure } from "@/hooks/use-chord-chart-song";
import { useSectionAccess } from "@/hooks/use-planning-center-access";

export const BackToSongs = () =>
  useSectionAccess().songs ? (
    <ParentLink to="/songs" className={buttonVariants({ variant: "outline" })}>
      Back to Songs
    </ParentLink>
  ) : null;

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
  return (
    <PageShell layout="center">
      {failure === "not-found" ? (
        <NotFoundMessage title="Song not found" action={<BackToSongs />} />
      ) : (
        <NotFoundMessage
          title="You can’t open this song"
          description={failureMessage(
            error,
            "Your Planning Center account can’t view songs in Services."
          )}
          action={<BackToSongs />}
        />
      )}
    </PageShell>
  );
};
