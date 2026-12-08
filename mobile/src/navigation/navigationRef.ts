import { createNavigationContainerRef } from "@react-navigation/native";
import type { ChatRoomTarget } from "../chat/chatLogic";
import { createNavQueue } from "../push/pushLogic";

export const navigationRef = createNavigationContainerRef();

const queue = createNavQueue<ChatRoomTarget>(
  () => navigationRef.isReady(),
  (params) =>
    // Tabs > Chat (stack) > ChatRoom. The chat list stays underneath, so Back returns to it.
    (navigationRef.navigate as (name: string, params: object) => void)("Tabs", {
      screen: "Chat",
      params: { screen: "ChatRoom", params },
    }),
);

/** Opens a chat room from anywhere (e.g. a tapped notification), waiting for the navigator if it is not mounted yet. */
export const openChatRoom = queue.request;
/** Call from NavigationContainer's onReady. */
export const flushPendingNavigation = queue.flush;

/** Opens the Chat tab (its list), e.g. when a match arrived without an id we could trust. */
export function openChatList(): void {
  if (navigationRef.isReady()) {
    (navigationRef.navigate as (name: string, params: object) => void)("Tabs", { screen: "Chat" });
  }
}

/** Goes back to the chat list (Tabs > Chat > ChatList), e.g. when the chat being viewed was removed. */
export function goToChatList(): void {
  if (navigationRef.isReady()) {
    (navigationRef.navigate as (name: string, params: object) => void)("Tabs", {
      screen: "Chat",
      params: { screen: "ChatList" },
    });
  }
}

/** Opens a match's full profile (Tabs > Chat > ViewProfile) from anywhere, e.g. from the chat actions sheet. */
export function openViewProfile(params: { matchId: string; matchMode?: string }): void {
  if (navigationRef.isReady()) {
    (navigationRef.navigate as (name: string, params: object) => void)("Tabs", {
      screen: "Chat",
      params: { screen: "ViewProfile", params },
    });
  }
}
