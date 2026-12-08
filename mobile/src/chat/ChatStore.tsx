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
import type { MatchSummaryDto } from "@hackrift/shared";
import { isApiError } from "../api/client";
import { matchApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { useSocket } from "../socket/SocketContext";
import { applyNewMessage, clearUnread, removeMatch, totalUnread } from "./chatLogic";

interface ChatStoreValue {
  matches: MatchSummaryDto[];
  loading: boolean;
  error: string | null;
  totalUnread: number;
  refresh: () => Promise<void>;
  /** Tell the store which chat is on screen so its messages are not counted as unread. */
  setOpenMatch: (matchId: string | null) => void;
  markMatchRead: (matchId: string) => void;
}
const ChatStoreContext = createContext<ChatStoreValue | null>(null);

/**
 * Global chat-list state, kept live by the app-wide socket (newMessage / messagesRead) whether or not the chat
 * tab has been opened, so previews, ordering and the unread badge are always current.
 */
export function ChatStoreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const me = user?.id ?? "";
  const { socket, connected } = useSocket();
  const [matches, setMatches] = useState<MatchSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const openMatch = useRef<string | null>(null);
  // Source of truth for event handlers: rapid successive socket events must build on each other, and React state
  // updates are asynchronous.
  const matchesRef = useRef<MatchSummaryDto[]>([]);
  const commit = useCallback((next: MatchSummaryDto[]) => {
    if (next === matchesRef.current) return; // nothing changed: do not re-render subscribers
    matchesRef.current = next;
    setMatches(next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const list = await matchApi.list();
      commit(list.map((m) => (m.id === openMatch.current ? { ...m, unreadCount: 0 } : m)));
      setError(null);
    } catch (e) {
      setError(isApiError(e) ? e.message : "Could not load your chats.");
    } finally {
      setLoading(false);
    }
  }, [commit]);

  // Initial load, and a refetch whenever the socket (re)connects so nothing sent while offline is missed.
  useEffect(() => {
    void refresh();
  }, [refresh, connected]);

  useEffect(() => {
    if (!socket) return;
    const onNew = (msg: Parameters<typeof applyNewMessage>[1]) => {
      const next = applyNewMessage(matchesRef.current, msg, me, openMatch.current);
      if (next) commit(next);
      else void refresh(); // a match we have not listed yet
    };
    const onRead = (p: { matchId: string; readerId: string }) => {
      if (p.readerId === me) commit(clearUnread(matchesRef.current, p.matchId)); // read on another device
    };
    // The other person deleted their account: their match disappears from the list right away.
    const onRemoved = (p: { matchId: string }) =>
      commit(removeMatch(matchesRef.current, p.matchId));
    socket.on("newMessage", onNew);
    socket.on("messagesRead", onRead);
    socket.on("matchRemoved", onRemoved);
    return () => {
      socket.off("newMessage", onNew);
      socket.off("messagesRead", onRead);
      socket.off("matchRemoved", onRemoved);
    };
  }, [socket, me, refresh, commit]);

  // These two are handed to effects as dependencies, so their identity MUST NOT change when `matches` does
  // (they used to be created inside the useMemo below, which made every unread update re-fire those effects).
  const setOpenMatch = useCallback(
    (id: string | null) => {
      openMatch.current = id;
      if (id) commit(clearUnread(matchesRef.current, id));
    },
    [commit],
  );
  const markMatchRead = useCallback(
    (id: string) => commit(clearUnread(matchesRef.current, id)),
    [commit],
  );

  const value = useMemo<ChatStoreValue>(
    () => ({
      matches,
      loading,
      error,
      totalUnread: totalUnread(matches),
      refresh,
      setOpenMatch,
      markMatchRead,
    }),
    [matches, loading, error, refresh, setOpenMatch, markMatchRead],
  );
  return <ChatStoreContext.Provider value={value}>{children}</ChatStoreContext.Provider>;
}

export function useChatStore(): ChatStoreValue {
  const ctx = useContext(ChatStoreContext);
  if (!ctx) throw new Error("useChatStore must be used inside <ChatStoreProvider>");
  return ctx;
}

/** Marks `matchId` as the open chat while the calling screen is mounted (its messages are not counted as unread). */
export function useOpenMatch(matchId: string): void {
  const { setOpenMatch } = useChatStore();
  useEffect(() => {
    setOpenMatch(matchId);
    return () => setOpenMatch(null);
  }, [matchId, setOpenMatch]);
}
