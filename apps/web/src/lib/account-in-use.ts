import type { PlanningCenterAccountsResponse } from "@pcobooster/contracts/http/accounts";

/** Tells apart the people, churches, and demo sessions one browser can be signed in to. */
export const accountInUse = ({
  accounts,
  demo,
  selectedAccountId,
  session,
}: PlanningCenterAccountsResponse): string =>
  JSON.stringify([
    session.userId,
    selectedAccountId ?? accounts[0]?.id ?? null,
    demo,
  ]);
