import { describe, expect, it } from "vitest";

import { newerLiveCommit } from "./already-live";

const commit = "1".repeat(40);
const served = "2".repeat(40);

/** A stage serving `web` and `api`, and GitHub's comparison of this commit with each. */
const context = (
  { web, api }: { web: string; api: string },
  comparisons: Readonly<Record<string, string>>
) => {
  const stageFetch: typeof fetch = async (input) => {
    const url = input instanceof Request ? input.url : input.toString();
    return await Promise.resolve(
      url.endsWith("/version")
        ? Response.json({ version: web })
        : Response.json({ status: "ok", version: api })
    );
  };
  const githubFetch: typeof fetch = async (input) => {
    const url = input instanceof Request ? input.url : input.toString();
    const status = comparisons[url.split("...")[1] ?? ""];
    return await Promise.resolve(
      status === undefined
        ? new Response("missing", { status: 404 })
        : Response.json({ status })
    );
  };
  return {
    origin: "https://stage.test",
    apiUrl: "https://api.github.test",
    repository: "owner/repo",
    commit,
    token: "token",
    stageFetch,
    githubFetch,
  };
};

describe(newerLiveCommit, () => {
  it("names the newer commit when both Workers already serve it", async () => {
    await expect(
      newerLiveCommit(
        context({ web: served, api: served }, { [served]: "ahead" })
      )
    ).resolves.toBe("2222222222222222222222222222222222222222");
  });

  it.each([
    ["an older commit", "behind"],
    ["this commit, so a manual run redeploys it", "identical"],
    ["a commit from another branch", "diverged"],
  ])("deploys over %s", async (_name, status) => {
    await expect(
      newerLiveCommit(
        context({ web: served, api: served }, { [served]: status })
      )
    ).resolves.toBeNull();
  });

  it("deploys when a failed deploy left one Worker behind", async () => {
    const older = "3".repeat(40);
    await expect(
      newerLiveCommit(
        context(
          { web: served, api: older },
          { [served]: "ahead", [older]: "behind" }
        )
      )
    ).resolves.toBeNull();
  });

  it("deploys over a version GitHub does not know", async () => {
    await expect(
      newerLiveCommit(context({ web: served, api: served }, {}))
    ).resolves.toBeNull();
  });
});
