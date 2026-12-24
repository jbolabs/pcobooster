/**
 * What a person sees while the browser is offline. TanStack Query holds changes made offline in
 * this tab and sends them on reconnect; until then they only look saved.
 */
export const describeOffline = (waitingChanges: number): string => {
  if (waitingChanges === 0) {
    return "You’re offline";
  }
  return waitingChanges === 1
    ? "Offline, 1 change waiting to save"
    : `Offline, ${String(waitingChanges)} changes waiting to save`;
};
