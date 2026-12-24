/** How long someone taken off a plan can be put back before Planning Center hears of it. */
export const REMOVAL_UNDO_WINDOW_MS = 8000;

interface HeldRemoval {
  /** Ends the wait: put back when `undone`, otherwise sent now. */
  readonly end: (undone: boolean) => void;
  /** Settles once the removal is undone, saved, or refused. */
  readonly done: Promise<void>;
}

const held = new Map<string, HeldRemoval>();

/**
 * Runs `remove` with a promise for whether the removal was undone, which it waits on before
 * writing anything. Returns what ends that wait early, or null if this removal is already held.
 */
export const holdRemoval = (
  planPersonId: string,
  remove: (undone: Promise<boolean>) => Promise<void>
): ((undone: boolean) => void) | null => {
  if (held.has(planPersonId)) {
    return null;
  }
  const decision = Promise.withResolvers<boolean>();
  const timer = setTimeout(() => {
    decision.resolve(false);
  }, REMOVAL_UNDO_WINDOW_MS);
  const end = (undone: boolean) => {
    clearTimeout(timer);
    decision.resolve(undone);
  };
  const run = async () => {
    try {
      await remove(decision.promise);
    } finally {
      held.delete(planPersonId);
    }
  };
  held.set(planPersonId, { end, done: run() });
  return end;
};

/** Sends every removal still in its undo window, so a later write sees the plan as shown. */
export const sendHeldRemovals = async (): Promise<void> => {
  await Promise.all(
    [...held.values()].map(async ({ end, done }) => {
      end(false);
      await done;
    })
  );
};
