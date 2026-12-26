const askBeforeLeaving = (event: BeforeUnloadEvent): void => {
  event.preventDefault();
};

/**
 * Shows several changes at once and saves them once `undone` says they weren’t taken back.
 * `apply` puts one on screen now and waits on its own promise before writing. Planning Center
 * hears of one at a time, which stays inside its rate limit. Answers which failed.
 */
export const writeHeldInTurn = async <Change>(
  changes: readonly Change[],
  undone: Promise<boolean>,
  apply: (change: Change, undone: Promise<boolean>) => Promise<void>
): Promise<Change[]> => {
  const writes = changes.map((change) => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    return {
      change,
      resolve,
      saved: Promise.allSettled([apply(change, promise)]),
    };
  });
  const isUndone = await undone;
  // Undone from the last, so each finds the page as it left it.
  const inOrder = isUndone ? writes.toReversed() : writes;
  const failed: Change[] = [];
  if (!isUndone) {
    // Leaving now would save only some of them.
    window.addEventListener("beforeunload", askBeforeLeaving);
  }
  for (const { change, resolve, saved } of inOrder) {
    resolve(isUndone);
    // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- one write at a time stays inside Planning Center's rate limit
    const [result] = await saved;
    if (result.status === "rejected") {
      failed.push(change);
    }
  }
  window.removeEventListener("beforeunload", askBeforeLeaving);
  return failed;
};
