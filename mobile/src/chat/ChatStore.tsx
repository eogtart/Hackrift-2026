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
import type { LabelChangedPayload, MatchSummaryDto, MatchUpgradedPayload } from "@hackrift/shared";
import { isApiError } from "../api/client";
import { matchApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { useSocket } from "../socket/SocketContext";
import {
  applyNewMessage,
  applyUpgrade,
  clearUnread,
  removeMatch,
  totalUnread,
  upgradeNoticeText,
} from "./chatLogic";
import {
  applyLabel,
  dropNotice,
  enqueueNotices,
  labelChangedMessage,
  type Notice,
} from "./labelLogic";
import { createUnmatchTracker, type RemovedMatchEvent } from "./unmatch";

interface ChatStoreValue {
  matches: MatchSummaryDto[];
  loading: boolean;
  error: string | null;
  totalUnread: number;
  refresh: () => Promise<void>;
  /** Tell the store which chat is on screen so its messages are not counted as unread. */
  setOpenMatch: (matchId: string | null) => void;
  markMatchRead: (matchId: string) => void;
  /** Unmatch (DELETE /matches/:matchId) and drop the chat from the list. Throws if the server refuses. */
  unmatch: (matchId: string) => Promise<void>;
  /** Renames a chat (PATCH /matches/:matchId/label). Throws if the server refuses. */
  updateLabel: (matchId: string, label: string) => Promise<void>;
  /** Banner lines waiting to be shown (label changes by the other person), oldest first. */
  notices: Notice[];
  pushNotices: (incoming: Notice[]) => void;
  dismissNotice: (id: string) => void;
  /** The latest match the OTHER person removed (unmatch or deleted account). Never set for this device's own unmatches. */
  removal: RemovedMatchEvent | null;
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
  const [notices, setNotices] = useState<Notice[]>([]);
  const [removal, setRemoval] = useState<RemovedMatchEvent | null>(null);
  const openMatch = useRef<string | null>(null);
  const unmatched = useRef(createUnmatchTracker());
  const removalSeq = useRef(0);
  const labelSeq = useRef(0);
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
    // The other person unmatched or deleted their account: the match disappears from the list right away. A match
    // this device removed itself is not announced ("this user has unmatched you" would be wrong).
    const onRemoved = (p: { matchId: string }) => {
      commit(removeMatch(matchesRef.current, p.matchId));
      if (unmatched.current.consume(p.matchId)) return;
      removalSeq.current += 1;
      setRemoval({ matchId: p.matchId, seq: removalSeq.current });
    };
    socket.on("newMessage", onNew);
    socket.on("messagesRead", onRead);
    // The other person renamed the chat: the list and the open chat update at once, and a banner says so.
    const onLabel = (p: LabelChangedPayload) => {
      commit(applyLabel(matchesRef.current, p.matchId, p.label));
      labelSeq.current += 1;
      const notice = {
        id: `label-${p.matchId}-${labelSeq.current}`, // fixed now: the updater below runs later
        message: labelChangedMessage(p),
      };
      setNotices((q) => enqueueNotices(q, [notice]));
    };
    socket.on("matchRemoved", onRemoved);
    // The two matched again in the other mode: it is still ONE chat, now in the new mode (colour + label) at once.
    // A banner tells you unless you are looking at that chat (its own notice line says it).
    const onUpgraded = (p: MatchUpgradedPayload) => {
      commit(applyUpgrade(matchesRef.current, p));
      if (openMatch.current === p.matchId) return;
      labelSeq.current += 1;
      const notice = {
        id: `upgrade-${p.matchId}-${labelSeq.current}`,
        message: upgradeNoticeText(p.partner.displayName, p.mode),
      };
      setNotices((q) => enqueueNotices(q, [notice]));
    };
    socket.on("labelChanged", onLabel);
    socket.on("matchUpgraded", onUpgraded);
    return () => {
      socket.off("newMessage", onNew);
      socket.off("messagesRead", onRead);
      socket.off("matchRemoved", onRemoved);
      socket.off("labelChanged", onLabel);
      socket.off("matchUpgraded", onUpgraded);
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

  const updateLabel = useCallback(
    async (id: string, label: string) => {
      const res = await matchApi.updateLabel(id, label);
      commit(applyLabel(matchesRef.current, id, res.match.label));
    },
    [commit],
  );
  const pushNotices = useCallback(
    (incoming: Notice[]) => setNotices((q) => enqueueNotices(q, incoming)),
    [],
  );
  const dismissNotice = useCallback((id: string) => setNotices((q) => dropNotice(q, id)), []);

  const unmatch = useCallback(
    async (id: string) => {
      unmatched.current.add(id); // before the request, so an event that beats the response is still recognised
      try {
        await matchApi.unmatch(id);
      } catch (e) {
        unmatched.current.remove(id);
        throw e;
      }
      commit(removeMatch(matchesRef.current, id));
    },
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
      unmatch,
      updateLabel,
      notices,
      pushNotices,
      dismissNotice,
      removal,
    }),
    [
      matches,
      loading,
      error,
      refresh,
      setOpenMatch,
      markMatchRead,
      unmatch,
      updateLabel,
      notices,
      pushNotices,
      dismissNotice,
      removal,
    ],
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
