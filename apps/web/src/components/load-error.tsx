import { failureMessage } from "@pcobooster/client/product-client";
import { Forbidden } from "@pcobooster/contracts/faults/forbidden";
import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { useAccessReview } from "@/components/access/access-review";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

const LOAD_FAILED_MESSAGE =
  "Planning Center didn’t answer. Try again in a moment.";

interface LoadErrorProps {
  /** What is missing, such as "Couldn't load songs". */
  title: string;
  error: Error | null;
  retrying: boolean;
  onRetry: () => void;
}

const describeError = (error: Error | null): string =>
  error === null
    ? LOAD_FAILED_MESSAGE
    : failureMessage(error, LOAD_FAILED_MESSAGE);

/** Tries again, or opens the access review when permissions are why, since trying won't help. */
const NextStepButton = ({
  error,
  retrying,
  onRetry,
  size,
}: Pick<LoadErrorProps, "error" | "retrying" | "onRetry"> & {
  size: "sm" | "default";
}) => {
  const { openReview, accessSettled, demo } = useAccessReview();
  if (error instanceof Forbidden && accessSettled && !demo) {
    return (
      <Button type="button" variant="outline" size={size} onClick={openReview}>
        Your access
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      size={size}
      disabled={retrying}
      onClick={onRetry}
    >
      {retrying ? "Trying again…" : "Try again"}
    </Button>
  );
};

/** One part of a page didn't load; the rest stays usable around it. */
export const LoadErrorAlert = ({
  title,
  error,
  retrying,
  onRetry,
}: LoadErrorProps) => (
  <Alert>
    <CircleAlert aria-hidden />
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription>
      <p>{describeError(error)}</p>
      <NextStepButton
        error={error}
        retrying={retrying}
        onRetry={onRetry}
        size="sm"
      />
    </AlertDescription>
  </Alert>
);

/** A page has nothing to show because its read failed. */
export const LoadErrorPage = ({
  title,
  error,
  retrying,
  onRetry,
  action,
}: LoadErrorProps & {
  /** Another way forward, beside Try again. */
  action?: ReactNode;
}) => (
  <Empty role="alert">
    <EmptyHeader>
      <EmptyTitle>
        <h2>{title}</h2>
      </EmptyTitle>
      <EmptyDescription>{describeError(error)}</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <div className="flex flex-wrap justify-center gap-2">
        <NextStepButton
          error={error}
          retrying={retrying}
          onRetry={onRetry}
          size="default"
        />
        {action}
      </div>
    </EmptyContent>
  </Empty>
);
