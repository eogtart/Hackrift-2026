import { useCallback } from "react";
import { Alert, Platform, ToastAndroid } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { Mode } from "@hackrift/shared";
import { isApiError } from "../api/client";
import { viewProfileParams } from "../profile/viewProfileLogic";
import { useChatStore } from "./ChatStore";
import { confirmUnmatch, showMatchMenu, type AlertFn } from "./unmatch";

export interface MatchActionTarget {
  matchId: string;
  name: string;
  matchMode?: Mode;
}

type Nav = { navigate: (screen: string, params?: object) => void };

const alertFn: AlertFn = (title, message, buttons) => Alert.alert(title, message, buttons);
const notify = (text: string) =>
  Platform.OS === "android" ? ToastAndroid.show(text, ToastAndroid.SHORT) : Alert.alert(text);

/**
 * The "..." menu of a match (chat list row or chat room header): View Profile and Unmatch (with confirmation).
 * Must be used inside the Chat stack, whose screens include ViewProfile and ChatList.
 */
export function useMatchActions() {
  const navigation = useNavigation<Nav>();
  const { unmatch } = useChatStore();

  const viewProfile = useCallback(
    (t: MatchActionTarget) => navigation.navigate("ViewProfile", viewProfileParams(t)),
    [navigation],
  );

  const askUnmatch = useCallback(
    (t: MatchActionTarget, afterUnmatch?: () => void) =>
      confirmUnmatch({
        name: t.name,
        alert: alertFn,
        onConfirm: () => {
          void (async () => {
            try {
              await unmatch(t.matchId); // removes it from the list too
              afterUnmatch?.();
              notify("Unmatched");
            } catch (e) {
              Alert.alert(
                "Could not unmatch",
                isApiError(e) ? e.message : "Could not reach the server. Please try again.",
              );
            }
          })();
        },
      }),
    [unmatch],
  );

  const openMenu = useCallback(
    (t: MatchActionTarget, afterUnmatch?: () => void) =>
      showMatchMenu({
        name: t.name,
        alert: alertFn,
        onViewProfile: () => viewProfile(t),
        onUnmatch: () => askUnmatch(t, afterUnmatch),
      }),
    [viewProfile, askUnmatch],
  );

  return { openMenu, viewProfile, askUnmatch };
}
