import {
  failureMessage,
  failureStatus,
} from "@pcobooster/client/product-client";
import type { QueryClient, UseMutationOptions } from "@tanstack/react-query";
import { toast } from "sonner";

const TOO_MANY_REQUESTS = 429;
const SERVER_ERRORS_START = 500;

/** Whether sending the same thing again can work: a dropped connection or a busy server. */
export const isWorthRetrying = (error: Error): boolean => {
  const status = failureStatus(error);
  return (
    status === undefined ||
    status === TOO_MANY_REQUESTS ||
    status >= SERVER_ERRORS_START
  );
};

const shownFailures = new Map<string, string | number>();

/** Takes down a field's failure once it is saved again, so an old retry can't undo new text. */
export const dismissFailedSave = (field: string) => {
  const toastId = shownFailures.get(field);
  if (toastId !== undefined) {
    shownFailures.delete(field);
    toast.dismiss(toastId);
  }
};

/**
 * Says a save failed and keeps what was typed: fields that save as they are left may be gone
 * by then, so the message stays until it is retried or closed.
 */
export const showFailedSave = ({
  field,
  name,
  error,
  onRetry,
}: {
  /** Identifies what was being saved; a newer save of it replaces this message. */
  field: string;
  /** What was being saved, as it reads after "Couldn't save". */
  name: string;
  error: Error;
  onRetry: () => void;
}) => {
  dismissFailedSave(field);
  if (!isWorthRetrying(error)) {
    toast.error(failureMessage(error, `Couldn't save ${name}.`));
    return;
  }
  shownFailures.set(
    field,
    toast.error(`Couldn't save ${name}.`, {
      duration: Infinity,
      closeButton: true,
      action: { label: "Try again", onClick: onRetry },
    })
  );
};

/** Runs a mutation outside its hook, whose page may have moved on; a failure shows its own message. */
export const retryMutation = async <Data, Input, Context>(
  queryClient: QueryClient,
  options: UseMutationOptions<Data, Error, Input, Context>,
  input: Input
): Promise<void> => {
  try {
    await queryClient
      .getMutationCache()
      .build(queryClient, options)
      .execute(input);
  } catch {
    // `onError` has already offered another try.
  }
};
