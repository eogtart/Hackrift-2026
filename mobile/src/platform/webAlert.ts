/** The two browser dialogs a web Alert is built from (injectable for tests). */
export interface WebDialogs {
  alert: (text: string) => void;
  confirm: (text: string) => boolean;
}
export interface AlertButton {
  text?: string;
  style?: "default" | "cancel" | "destructive";
  onPress?: (value?: string) => void;
}

/**
 * react-native-web's Alert.alert does nothing, which would silently break every confirmation in the app (unmatch,
 * sign out, delete account) and every error message. This maps it to window.alert / window.confirm:
 *  - no buttons or one button: an alert, then that button's onPress;
 *  - several buttons: a confirm. OK runs the last non-cancel button (the action), Cancel runs the cancel button.
 */
export function runWebAlert(
  title: string,
  message: string | undefined,
  buttons: AlertButton[] | undefined,
  dialogs: WebDialogs,
): void {
  const text = [title, message].filter(Boolean).join("\n\n");
  if (!buttons || buttons.length === 0) return dialogs.alert(text);
  if (buttons.length === 1) {
    dialogs.alert(text);
    buttons[0]!.onPress?.();
    return;
  }
  const cancel = buttons.find((b) => b.style === "cancel");
  const action = [...buttons].reverse().find((b) => b !== cancel);
  if (dialogs.confirm(text)) action?.onPress?.();
  else cancel?.onPress?.();
}
