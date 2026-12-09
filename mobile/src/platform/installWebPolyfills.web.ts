import { Alert } from "react-native";
import { runWebAlert, type AlertButton } from "./webAlert";

// react-native-web ships an Alert.alert that is a no-op; route it to the browser's own dialogs.
Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) =>
  runWebAlert(title, message, buttons, {
    alert: (t) => window.alert(t),
    confirm: (t) => window.confirm(t),
  });
