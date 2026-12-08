import type { AlertButton } from "react-native";

/** The function shape of `Alert.alert`, injected so the flow can be tested without react-native. */
export type AlertFn = (title: string, message?: string, buttons?: AlertButton[]) => void;

/** The text of the unmatch confirmation. */
export const unmatchPrompt = (name: string) => ({
  title: `Unmatch ${name}?`,
  message: `Are you sure you want to unmatch ${name}? This will delete your chat history and you will not be able to message them again.`,
});

/** Shows the confirmation. `onConfirm` runs only if "Unmatch" is pressed; "Cancel" does nothing. */
export function confirmUnmatch(opts: {
  name: string;
  alert: AlertFn;
  onConfirm: () => void;
}): void {
  const { title, message } = unmatchPrompt(opts.name);
  opts.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Unmatch", style: "destructive", onPress: opts.onConfirm },
  ]);
}

/** The "..." menu of a chat: View Profile, Unmatch, Cancel. */
export function showMatchMenu(opts: {
  name: string;
  alert: AlertFn;
  onViewProfile: () => void;
  onUnmatch: () => void;
}): void {
  opts.alert(opts.name, undefined, [
    { text: "View Profile", onPress: opts.onViewProfile },
    { text: "Unmatch", style: "destructive", onPress: opts.onUnmatch },
    { text: "Cancel", style: "cancel" },
  ]);
}

/**
 * Match ids this device unmatched itself. When the server (or another of this person's devices) reports the same match
 * removed, the passive "this user has unmatched you" alert must not show: nobody unmatched this person here.
 */
export function createUnmatchTracker() {
  const ids = new Set<string>();
  return {
    add: (matchId: string) => void ids.add(matchId),
    remove: (matchId: string) => void ids.delete(matchId),
    has: (matchId: string) => ids.has(matchId),
    /** True (once) if this device unmatched it itself. */
    consume: (matchId: string) => ids.delete(matchId),
  };
}

/** The part of a react-navigation route that matters here. */
export interface RouteLike {
  name: string;
  params?: unknown;
}

/** Is the user looking at this match's chat room or profile right now? */
export function isViewingMatch(route: RouteLike | undefined | null, matchId: string): boolean {
  if (!route || (route.name !== "ChatRoom" && route.name !== "ViewProfile")) return false;
  const p = route.params as { matchId?: unknown } | undefined;
  return p?.matchId === matchId;
}

/** A match the other person removed, as published by the chat store. `seq` makes every event distinct. */
export interface RemovedMatchEvent {
  matchId: string;
  seq: number;
}

export const REMOVED_TITLE = "Unmatched";
export const REMOVED_MESSAGE = "This user has unmatched you.";

/**
 * What to do when a match was removed by the other person: tell the viewer and send them back to the chat list, but
 * only if they are looking at that match right now. Otherwise the list has already dropped it and nothing is shown.
 */
export function handleMatchRemoved(opts: {
  event: RemovedMatchEvent | null;
  currentRoute: RouteLike | undefined | null;
  alert: AlertFn;
  goToChatList: () => void;
}): boolean {
  const { event, currentRoute, alert, goToChatList } = opts;
  if (!event || !isViewingMatch(currentRoute, event.matchId)) return false;
  alert(REMOVED_TITLE, REMOVED_MESSAGE);
  goToChatList();
  return true;
}
