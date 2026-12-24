import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { sendHeldRemovals } from "@/lib/schedule/held-removals";

/**
 * Undo ends with the page: going to another one, closing the tab, or switching away from the
 * app on a phone sends the removals already chosen.
 */
export const useSendHeldRemovals = () => {
  const router = useRouter();
  useEffect(() => {
    const stopWatchingRoute = router.subscribe(
      "onBeforeNavigate",
      ({ pathChanged }) => {
        if (pathChanged) {
          void sendHeldRemovals();
        }
      }
    );
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        void sendHeldRemovals();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      stopWatchingRoute();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [router]);
};
