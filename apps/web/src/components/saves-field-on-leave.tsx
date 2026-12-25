import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { finishTyping } from "@/lib/finish-typing";

/**
 * Fields save when they lose focus, which leaving the page with the Back button, a shortcut or
 * a reload never makes them do. This does, so what was just typed is saved. Changing only the
 * page's search, as a list's search box does while someone types, leaves the field alone.
 */
export const SavesFieldOnLeave = (): null => {
  const router = useRouter();
  useEffect(() => {
    const stopWatching = router.subscribe("onBeforeNavigate", (event) => {
      if (event.pathChanged) {
        finishTyping();
      }
    });
    window.addEventListener("beforeunload", finishTyping);
    window.addEventListener("pagehide", finishTyping);
    return () => {
      stopWatching();
      window.removeEventListener("beforeunload", finishTyping);
      window.removeEventListener("pagehide", finishTyping);
    };
  }, [router]);
  return null;
};
