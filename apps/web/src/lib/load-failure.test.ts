import { setTimeout } from "node:timers/promises";

import { Forbidden } from "@pcobooster/contracts/faults/forbidden";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { loadFailureOf, readFailureOf } from "@/lib/load-failure";

/** A query whose reads answer in the order given; an error is a read that fails. */
const readOf = async (...answers: (string[] | Error)[]) => {
  const observer = new QueryObserver<string[]>(new QueryClient(), {
    queryKey: ["songs"],
    queryFn: async () => {
      const answer = answers.shift();
      return answer instanceof Error || answer === undefined
        ? await Promise.reject(answer ?? new Error("Nothing left to answer"))
        : await Promise.resolve(answer);
    },
    retry: false,
  });
  // Stays subscribed, as a mounted screen is.
  observer.subscribe(() => {});
  await observer.refetch();
  return observer;
};

describe(loadFailureOf, () => {
  it("reports a first read that failed, and reads it again", async () => {
    const songs = await readOf(new Error("Planning Center didn’t answer"), [
      "Kindle",
    ]);

    const failure = loadFailureOf([songs.getCurrentResult()]);
    expect(failure?.error.message).toBe("Planning Center didn’t answer");

    failure?.handleRetry();
    await setTimeout(0);
    expect(songs.getCurrentResult().data).toStrictEqual(["Kindle"]);
  });

  it("finds the failed read among ones that worked", async () => {
    const plans = await readOf(["Dec 27"]);
    const songs = await readOf(new Error("Songs failed"));

    expect(
      loadFailureOf([plans.getCurrentResult(), songs.getCurrentResult()])?.error
        .message
    ).toBe("Songs failed");
  });

  it("stays quiet when a refresh fails over an earlier answer, or there is no access", async () => {
    const refreshed = await readOf(["Kindle"], new Error("Refresh failed"));
    await refreshed.refetch();
    const hidden = await readOf(new Forbidden({ message: "No songs access" }));

    expect([
      refreshed.getCurrentResult().error?.message,
      loadFailureOf([refreshed.getCurrentResult()]),
      loadFailureOf([hidden.getCurrentResult()]),
    ]).toStrictEqual(["Refresh failed", null, null]);
  });
});

describe(readFailureOf, () => {
  it("reports a refused read when nothing else failed", async () => {
    const hidden = await readOf(new Forbidden({ message: "No songs access" }));
    const plans = await readOf(["Dec 27"]);
    const reads = [hidden.getCurrentResult(), plans.getCurrentResult()];

    expect(readFailureOf(reads)?.error.message).toBe("No songs access");
  });

  it("puts a read worth trying again before a refused one", async () => {
    const hidden = await readOf(new Forbidden({ message: "No songs access" }));
    const songs = await readOf(new Error("Songs failed"));
    const reads = [hidden.getCurrentResult(), songs.getCurrentResult()];

    expect(readFailureOf(reads)?.error.message).toBe("Songs failed");
  });
});
