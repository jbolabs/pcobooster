import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { useAccountsQuery } from "@/hooks/use-account-panel";
import { accountInUse } from "@/lib/account-in-use";
import { ACCOUNT_PANEL_CACHE_KEY } from "@/lib/account-panel-cache";
import { queryKeys } from "@/lib/query-keys";

const openServices = () => {
  window.location.assign("/services");
};

/**
 * Tabs share one sign-in. When another tab switches account, this one starts over in it, so it
 * never shows one church while saving to another. When another tab signs out, asking who is
 * signed in answers 401, which leads this one to sign-in too.
 */
export const useFollowAccount = (startOver: () => void = openServices) => {
  const queryClient = useQueryClient();
  const { data } = useAccountsQuery();
  const shownRef = useRef<string | null>(null);

  useEffect(() => {
    // Only other tabs' writes arrive as storage events.
    const askAgain = ({ key }: StorageEvent) => {
      if (key === ACCOUNT_PANEL_CACHE_KEY) {
        void queryClient.refetchQueries({ queryKey: queryKeys.accounts() });
      }
    };
    window.addEventListener("storage", askAgain);
    return () => {
      window.removeEventListener("storage", askAgain);
    };
  }, [queryClient]);

  useEffect(() => {
    if (data === undefined) {
      return;
    }
    const inUse = accountInUse(data);
    if (shownRef.current !== null && shownRef.current !== inUse) {
      startOver();
      return;
    }
    shownRef.current = inUse;
  }, [data, startOver]);
};
