import { startTransition } from "react";

/** Runs a plan write; mutations report their own failures and restore the plan. */
export const runQuietly = (task: () => Promise<void>) => {
  startTransition(async () => {
    try {
      await task();
    } catch {
      // Already reported by the mutation's error toast.
    }
  });
};
