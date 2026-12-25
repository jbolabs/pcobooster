import { Alert } from "react-native";

/** Asks before something that can't be undone, in the system's own dialog. */
export const confirmDestructive = ({
  title,
  message,
  action,
  onConfirm,
}: {
  title: string;
  message: string;
  action: string;
  onConfirm: () => void;
}): void => {
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: action, style: "destructive", onPress: onConfirm },
  ]);
};
