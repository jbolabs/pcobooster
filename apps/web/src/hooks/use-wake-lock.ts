import { useEffect } from "react";

/**
 * Keeps the screen on while mounted. The browser drops the lock whenever the page is hidden, so
 * it is asked for again on return. Browsers without wake locks, and refusals such as low-power
 * mode, leave the screen to the device.
 */
export const useWakeLock = (): void => {
  useEffect(() => {
    let current = true;
    let lock: WakeLockSentinel | null = null;
    const hold = async () => {
      if (
        !("wakeLock" in navigator) ||
        document.visibilityState !== "visible"
      ) {
        return;
      }
      try {
        const held = await navigator.wakeLock.request("screen");
        if (current) {
          lock = held;
        } else {
          await held.release();
        }
      } catch {
        lock = null;
      }
    };
    const handleVisibility = () => {
      void hold();
    };
    void hold();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      void lock?.release();
    };
  }, []);
};
