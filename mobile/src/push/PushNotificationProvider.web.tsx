import type { ReactNode } from "react";

/**
 * Web version: push notifications are native only (Expo push tokens do not exist in a browser, and expo-notifications
 * would throw), so nothing is registered or imported here. Chats still update live through the socket.
 */
export function PushNotificationProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
