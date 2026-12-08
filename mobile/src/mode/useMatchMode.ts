import type { Mode } from "@hackrift/shared";
import { useChatStore } from "../chat/ChatStore";
import { resolveMatchMode } from "./modeTheme";
import { useTheme } from "./themeContext";

/** The mode a chat belongs to (see resolveMatchMode): never the user's current mode when the chat list knows better. */
export function useMatchMode(matchId: string, param?: Mode): Mode {
  const { matches } = useChatStore();
  const current = useTheme().mode;
  return resolveMatchMode(param, matches.find((m) => m.id === matchId)?.mode, current);
}
