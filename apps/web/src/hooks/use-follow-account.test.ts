import { setTimeout } from "node:timers/promises";

// @vitest-environment happy-dom
import type { PlanningCenterAccountsResponse } from "@pcobooster/contracts/http/accounts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { useFollowAccount } from "@/hooks/use-follow-account";
import { queryKeys } from "@/lib/query-keys";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const signedInTo = (
  accountId: string,
  updatedAt = "2026-12-01T00:00:00Z"
): PlanningCenterAccountsResponse => ({
  session: {
    userId: "casey",
    name: "Casey Monroe",
    email: "casey@example.com",
    image: null,
  },
  selectedAccountId: accountId,
  accounts: [
    {
      id: accountId,
      providerId: "planning-center",
      updatedAt,
      identity: null,
    },
  ],
  demo: false,
});

/** Opens a tab on the first account, then gives it each later answer about who is signed in. */
const startsOverAfter = async (
  ...answers: PlanningCenterAccountsResponse[]
): Promise<number> => {
  let startsOver = 0;
  const startOver = () => {
    startsOver += 1;
  };
  const client = new QueryClient();
  const Tab = () => {
    useFollowAccount(startOver);
    return null;
  };
  const [first, ...later] = answers;
  client.setQueryData(queryKeys.accounts(), first);
  const root = createRoot(document.createElement("div"));
  await act(async () => {
    await Promise.resolve();
    root.render(
      createElement(QueryClientProvider, { client }, createElement(Tab))
    );
  });
  await act(async () => {
    for (const answer of later) {
      client.setQueryData(queryKeys.accounts(), answer);
    }
    // Query tells its observers on the next tick.
    await setTimeout(0);
  });
  act(() => {
    root.unmount();
  });
  return startsOver;
};

describe(useFollowAccount, () => {
  it("starts over when another tab switched church", async () => {
    await expect(
      startsOverAfter(signedInTo("harbor-light"), signedInTo("grace-hill"))
    ).resolves.toBe(1);
  });

  it("stays put when the same account answers again", async () => {
    await expect(
      startsOverAfter(
        signedInTo("harbor-light"),
        signedInTo("harbor-light", "2026-12-24T00:00:00Z")
      )
    ).resolves.toBe(0);
  });
});
