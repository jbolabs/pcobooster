/** Does each in turn, which stays inside Planning Center's rate limit, and answers which failed. */
export const inTurn = async <Entry, Done>(
  entries: readonly Entry[],
  run: (entry: Entry) => Promise<Done>
) => {
  const done: { readonly entry: Entry; readonly result: Done }[] = [];
  const failed: Entry[] = [];
  for (const entry of entries) {
    try {
      // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- one write at a time stays inside Planning Center's rate limit
      done.push({ entry, result: await run(entry) });
    } catch {
      failed.push(entry);
    }
  }
  return { done, failed };
};
