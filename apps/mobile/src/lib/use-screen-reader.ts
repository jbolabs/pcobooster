import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** Whether VoiceOver is on, kept current while the screen shows. */
export const useScreenReader = (): boolean => {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const subscription = AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      setEnabled
    );
    void (async () => {
      setEnabled(await AccessibilityInfo.isScreenReaderEnabled());
    })();
    return () => {
      subscription.remove();
    };
  }, []);
  return enabled;
};
