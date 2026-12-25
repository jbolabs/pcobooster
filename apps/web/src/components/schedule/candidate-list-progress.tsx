import type { CandidateListProgress as Progress } from "@pcobooster/planning-center-models/candidate-list";

import { InlineRetry } from "@/components/inline-retry";
import { HoverLabel } from "@/components/ui/hover-card";
import { LoadingBar } from "@/components/ui/loading-bar";
import type { LoadFailure } from "@/lib/load-failure";

interface CandidateListProgressProps {
  progress: Progress | undefined;
  isFetching: boolean;
  isEnriching: boolean;
  failure: LoadFailure | null;
}

const describeProgress = ({
  candidateCount,
  detailedCount,
  historyLoaded,
}: Progress): string => {
  const history = historyLoaded ? "Serving history loaded" : "Loading history";
  const people = candidateCount === 1 ? "person" : "people";
  return `${history}; availability for ${detailedCount} of ${candidateCount} ${people}.`;
};

/**
 * The candidate list's loading line. While history and availability arrive it is only the thin
 * loading bar, so the list never shifts; hovering the bar shows how much has loaded. A failed part
 * is the one case worth interrupting for, so it adds a line with a way forward.
 */
export const CandidateListProgress = ({
  progress,
  isFetching,
  isEnriching,
  failure,
}: CandidateListProgressProps) => {
  const loading = isFetching || isEnriching;
  const description =
    progress !== undefined && isEnriching ? describeProgress(progress) : null;
  return (
    <>
      <div className="relative -my-1 shrink-0">
        <LoadingBar active={loading} />
        {description === null ? null : (
          <HoverLabel
            label={description}
            side="bottom"
            align="start"
            trigger={
              <div className="absolute inset-x-0 -inset-y-1.5 cursor-default" />
            }
          />
        )}
        <span className="sr-only" aria-live="polite">
          {description ?? ""}
        </span>
      </div>
      {failure === null ? null : (
        <InlineRetry
          label="Couldn’t load some history or availability."
          failure={failure}
        />
      )}
    </>
  );
};
