import type { Mode } from "@hackrift/shared";
import { useChatStore } from "../chat/ChatStore";
import { currentLabel } from "../chat/labelLogic";
import { resolveMatchMode } from "./modeTheme";
import { useTheme } from "./themeContext";

/** The mode a chat belongs to (see resolveMatchMode): never the user's current mode when the chat list knows better. */
export function useMatchMode(matchId: string, param?: Mode): Mode {
  const { matches } = useChatStore();
  const current = useTheme().mode;
  return resolveMatchMode(param, matches.find((m) => m.id === matchId)?.mode, current);
}

/** What a chat is called right now (it can be renamed live): the list's label, else the mode's default. */
export function useMatchLabel(matchId: string, mode: Mode): string {
  const { matches } = useChatStore();
  return currentLabel(matches, matchId, mode);
}
