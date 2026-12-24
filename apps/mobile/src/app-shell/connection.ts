import { onlineManager } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";

const subscribe = (notify: () => void) => onlineManager.subscribe(notify);
const isOnline = () => onlineManager.isOnline();

/** Whether the device has a connection. Reads wait while it has none, and resume by themselves. */
export const useIsOnline = (): boolean =>
  useSyncExternalStore(subscribe, isOnline, isOnline);

/**
 * Runs a pull to refresh, and stops waiting for it once the device is offline: the reads pause
 * there, so their promise would hold the spinner until the connection comes back.
 */
export const refreshWhileOnline = async <Result>(
  refresh: () => Promise<Result>
): Promise<void> => {
  if (!onlineManager.isOnline()) {
    return;
  }
  const lost = Promise.withResolvers<null>();
  const unsubscribe = onlineManager.subscribe((online) => {
    if (!online) {
      lost.resolve(null);
    }
  });
  try {
    await Promise.race([refresh(), lost.promise]);
  } finally {
    unsubscribe();
  }
};

/** A scroll view's pull to refresh, which ends when the reads do or the connection is lost. */
export const usePullToRefresh = <Result>(refresh: () => Promise<Result>) => {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    setRefreshing(true);
    void (async () => {
      try {
        await refreshWhileOnline(refresh);
      } catch {
        // Each read that failed shows its own error on the screen.
      }
      setRefreshing(false);
    })();
  };
  return { refreshing, onRefresh };
};
