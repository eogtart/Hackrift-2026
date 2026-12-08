import { useEffect, useRef, type ReactNode } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { matchApi, pushApi } from "../api/endpoints";
import { registerLogoutHook } from "../auth/logoutHooks";
import { useChatStore } from "../chat/ChatStore";
import { openChatRoom } from "../navigation/navigationRef";
import { createSeenSet, parsePushData, resolveProjectId } from "./pushLogic";

const alreadyHandled = createSeenSet();

/**
 * Asks for permission and returns this device's Expo push token, or null when push is not possible here. NEVER throws:
 * emulators, denied permission, a project without an EAS id, and Expo Go on Android SDK 53+ (which removed remote
 * push) all just mean "no push".
 */
async function getExpoPushToken(): Promise<string | null> {
  try {
    if (!Device.isDevice) return null; // simulators/emulators cannot receive remote push
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Matches and messages",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return null;
    const projectId = resolveProjectId(Constants);
    const res = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    return res.data;
  } catch (err) {
    console.warn(
      "Push notifications unavailable on this build:",
      err instanceof Error ? err.message : err,
    );
    return null;
  }
}

/**
 * Mounted only while signed in (inside ChatStoreProvider and above the navigator). On mount it registers the push
 * token with the server; on logout the token is cleared first (see auth/logoutHooks) so a shared phone stops
 * receiving this user's notifications. Tapping a notification opens that chat, including a cold start.
 */
export function PushNotificationProvider({ children }: { children: ReactNode }) {
  const { matches } = useChatStore();
  const matchesRef = useRef(matches);
  matchesRef.current = matches;
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    } catch (err) {
      console.warn("Could not set the notification handler:", err);
    }

    (async () => {
      const token = await getExpoPushToken();
      if (cancelled || !token) return;
      tokenRef.current = token;
      await pushApi
        .register(token)
        .catch((err) => console.warn("Push token registration failed:", err));
    })();

    const unregisterOnLogout = registerLogoutHook(async () => {
      const token = tokenRef.current;
      tokenRef.current = null;
      if (token) await pushApi.clear(token);
    });

    const openFromData = async (data: unknown) => {
      const parsed = parsePushData(data);
      if (!parsed) return;
      // The chat room needs the other person's name and id; the notification only carries the match id.
      let match = matchesRef.current.find((m) => m.id === parsed.matchId);
      if (!match)
        match = (await matchApi.list().catch(() => [])).find((m) => m.id === parsed.matchId);
      if (!match || cancelled) return;
      openChatRoom({
        matchId: match.id,
        name: match.user.displayName,
        otherUserId: match.user.userId,
      });
    };
    const onResponse = (r: Notifications.NotificationResponse) => {
      if (alreadyHandled(r.notification.request.identifier)) return;
      void openFromData(r.notification.request.content.data);
    };

    let subscription: Notifications.EventSubscription | undefined;
    try {
      subscription = Notifications.addNotificationResponseReceivedListener(onResponse);
      // The app was launched by tapping a notification.
      void Notifications.getLastNotificationResponseAsync().then((r) => r && onResponse(r));
    } catch (err) {
      console.warn("Could not listen for notification taps:", err);
    }

    return () => {
      cancelled = true;
      unregisterOnLogout();
      subscription?.remove();
    };
  }, []);

  return <>{children}</>;
}
