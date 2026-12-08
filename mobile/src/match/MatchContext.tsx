import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { View } from "react-native";
import { chatTargetFromPartner } from "../chat/chatLogic";
import { useChatStore } from "../chat/ChatStore";
import { MatchModal } from "../components/MatchModal";
import { openChatList, openChatRoom } from "../navigation/navigationRef";
import { useSocket } from "../socket/SocketContext";
import { createMatchGate, parseNewMatch, type ActiveMatch } from "./matchLogic";

interface MatchContextValue {
  /** Shows "It's a match!" (used by the swipe screen). Ignored if this match was already shown. */
  showMatch: (match: ActiveMatch) => void;
}
const MatchContext = createContext<MatchContextValue>({ showMatch: () => undefined });

/**
 * App-wide "It's a match!". Mounted above the navigator (inside the socket and chat providers), so it appears
 * wherever the user is when the server announces a match: the person who did NOT swipe gets it live. Every match is
 * shown once, whether it arrives as the swipe response, as the `newMatch` event, or both.
 */
export function MatchProvider({ children }: { children: ReactNode }) {
  const { socket } = useSocket();
  const { refresh } = useChatStore();
  const gate = useRef(createMatchGate());
  // A queue, so two matches in quick succession are each shown rather than the second replacing the first.
  const [queue, setQueue] = useState<ActiveMatch[]>([]);

  const showMatch = useCallback((match: ActiveMatch) => {
    if (gate.current.claim(match.matchId)) setQueue((q) => [...q, match]);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onNewMatch = (payload: unknown) => {
      const match = parseNewMatch(payload);
      if (!match) return;
      void refresh(); // the chat list does not know this match yet
      showMatch(match);
    };
    socket.on("newMatch", onNewMatch);
    return () => void socket.off("newMatch", onNewMatch);
  }, [socket, refresh, showMatch]);

  const active = queue[0] ?? null;
  const close = useCallback(() => setQueue((q) => q.slice(1)), []);
  const sendMessage = useCallback(() => {
    if (!active) return;
    close();
    void refresh();
    if (active.matchId)
      openChatRoom(chatTargetFromPartner(active.matchId, active.partner, active.mode));
    else openChatList();
  }, [active, close, refresh]);

  const value = useMemo(() => ({ showMatch }), [showMatch]);
  return (
    <MatchContext.Provider value={value}>
      {/* A full-size container: the match overlay fills it and is drawn over the navigator. */}
      <View style={{ flex: 1 }}>
        {children}
        <MatchModal
          partner={active?.partner ?? null}
          mode={active?.mode ?? null}
          onClose={close}
          onSendMessage={sendMessage}
        />
      </View>
    </MatchContext.Provider>
  );
}

export const useMatch = () => useContext(MatchContext);
