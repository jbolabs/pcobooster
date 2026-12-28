import { WifiOff } from "@pcobooster/ui/icons";
import { onlineManager, useMutationState } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";

import { describeOffline } from "@/lib/offline";

const subscribe = (onChange: () => void): (() => void) =>
  onlineManager.subscribe(onChange);
const isOnline = (): boolean => onlineManager.isOnline();
const isOnlineOnServer = (): boolean => true;

/** Changes held in this tab until the browser is back online. */
const useWaitingChanges = (): number =>
  useMutationState({
    filters: { predicate: (mutation) => mutation.state.isPaused },
  }).length;

/**
 * Says so while the browser is offline: screens that need data keep their skeletons, and changes
 * already look saved, so neither explains itself.
 */
export const OfflineStatus = ({ className }: { className?: string }) => {
  const online = useSyncExternalStore(subscribe, isOnline, isOnlineOnServer);
  const waiting = useWaitingChanges();
  return (
    <output className={className}>
      {online ? null : (
        <span className="text-status-scheduled flex h-8 items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap">
          <WifiOff className="size-3.5" aria-hidden />
          {describeOffline(waiting)}
        </span>
      )}
    </output>
  );
};

const askBeforeLeaving = (event: BeforeUnloadEvent): void => {
  event.preventDefault();
};

/** Closing the tab would lose waiting changes, so the browser asks first. */
export const WaitingChangesGuard = (): null => {
  const hasWaiting = useWaitingChanges() > 0;
  useEffect(() => {
    if (hasWaiting) {
      window.addEventListener("beforeunload", askBeforeLeaving);
    }
    return () => {
      window.removeEventListener("beforeunload", askBeforeLeaving);
    };
  }, [hasWaiting]);
  return null;
};
