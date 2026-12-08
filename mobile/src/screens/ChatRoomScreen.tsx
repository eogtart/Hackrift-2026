import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  type ListRenderItem,
  type StyleProp,
  type TextStyle,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import type { RouteProp } from "@react-navigation/native";
import {
  MAX_MESSAGE_LENGTH,
  type MessageDto,
  type MessagesReadPayload,
  type SocketAck,
} from "@hackrift/shared";
import { isApiError } from "../api/client";
import { matchApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import {
  markSentRead,
  mergeMessage,
  mergeMessages,
  readIndicatorId,
  type ChatMessage,
  type ChatRoomTarget,
} from "../chat/chatLogic";
import { useOpenMatch } from "../chat/ChatStore";
import { Button, Centered } from "../components/ui";
import { waitForConnect } from "../socket/connectivity";
import { emitAck, useSocket } from "../socket/SocketContext";
import { themeFor } from "../mode/modeTheme";
import { useMatchMode } from "../mode/useMatchMode";
import { colors, spacing } from "../theme";

export type ChatStackParams = {
  ChatList: undefined;
  ChatRoom: ChatRoomTarget;
};

const keyExtractor = (m: ChatMessage) => m.clientId ?? m.id;
const LoadingMoreSpinner = () => <ActivityIndicator style={{ margin: spacing.md }} />;
/**
 * ListEmptyComponent of an inverted list. VirtualizedList does not wrap it in a cell: it clones it with the list's
 * inversion style as `style` (Android: scale -1, iOS: scaleY -1) to cancel the flip of the scroll view. It MUST apply
 * that style. A hand-written transform here only fixes one axis and leaves the text mirrored on Android.
 */
const EmptyChat = ({ style }: { style?: StyleProp<TextStyle> }) => (
  <Text style={[styles.system, style]}>You matched! Say hi 👋</Text>
);

const newClientId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function ChatRoomScreen({ route }: { route: RouteProp<ChatStackParams, "ChatRoom"> }) {
  const { matchId, otherUserId } = route.params;
  // Sent bubbles use the MATCH's colour (a string, so renderItem is stable), whatever mode the user is in now.
  const primary = themeFor(useMatchMode(matchId, route.params.matchMode)).primary;
  const { user } = useAuth();
  const me = user!.id;
  const { socket, connected } = useSocket();
  const headerHeight = useHeaderHeight();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const markedRef = useRef(false);

  const markRead = useCallback(() => {
    if (!socket?.connected) return;
    void emitAck(socket, "markAsRead", { matchId }).catch(() => undefined);
  }, [socket, matchId]);

  const loadFirstPage = useCallback(async () => {
    try {
      const page = await matchApi.messages(matchId);
      // merge: live events may already have arrived while this request was in flight
      setMessages((cur) => mergeMessages(cur, page.messages));
      setCursor((c) => (c === null || page.nextCursor === null ? page.nextCursor : c));
      setError(null);
    } catch (e) {
      setError(isApiError(e) ? e.message : "Could not load messages.");
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  // Tell the chat list which chat is open (so its messages are not counted as unread).
  useOpenMatch(matchId);

  // History over REST, independent of the socket so the screen is useful even while connecting.
  useEffect(() => {
    void loadFirstPage();
  }, [loadFirstPage]);

  // Join room:<matchId> on mount / every reconnect, leave on unmount, and keep the room in sync live.
  useEffect(() => {
    if (!socket) return;
    const sync = async () => {
      try {
        const res = await emitAck(socket, "joinRoom", { matchId });
        if (!res.ok) return setError(res.error.message);
        await loadFirstPage(); // fill any gap from while we were not in the room
        markRead();
      } catch {
        /* offline: the next connect event retries */
      }
    };
    const onNew = (m: MessageDto) => {
      if (m.matchId !== matchId) return;
      setMessages((cur) => mergeMessage(cur, m));
      if (m.receiverId === me) markRead();
    };
    const onRead = (p: MessagesReadPayload) => {
      if (p.matchId === matchId && p.readerId !== me) setMessages((cur) => markSentRead(cur, p));
    };
    socket.on("connect", sync);
    socket.on("newMessage", onNew);
    socket.on("messagesRead", onRead);
    if (socket.connected) void sync();
    return () => {
      socket.off("connect", sync);
      socket.off("newMessage", onNew);
      socket.off("messagesRead", onRead);
      if (socket.connected) socket.emit("leaveRoom", { matchId });
    };
  }, [socket, matchId, me, loadFirstPage, markRead]);

  // First time history is on screen, mark what the other person sent as read.
  useEffect(() => {
    if (!loading && !markedRef.current) {
      markedRef.current = true;
      markRead();
    }
  }, [loading, markRead]);

  const readId = useMemo(() => readIndicatorId(messages, me), [messages, me]);

  const loadMore = useCallback(() => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    matchApi
      .messages(matchId, cursor)
      .then((page) => {
        setMessages((cur) => mergeMessages(cur, page.messages));
        setCursor(page.nextCursor);
      })
      .catch(() => undefined) // leave the cursor; scrolling again retries
      .finally(() => setLoadingMore(false));
  }, [cursor, loadingMore, matchId]);

  const deliver = useCallback(
    async (text: string, clientId: string) => {
      const fail = () =>
        setMessages((cur) =>
          cur.map((m) => (m.clientId === clientId ? { ...m, status: "failed" as const } : m)),
        );
      if (!socket) return fail();
      try {
        // Not connected yet (reconnecting, or just refreshed the token): give it a few seconds before failing.
        if (!(await waitForConnect(socket))) return fail();
        const res = await emitAck<SocketAck<{ message: MessageDto }>>(socket, "sendMessage", {
          matchId,
          text,
          clientId,
        });
        if (res.ok) setMessages((cur) => mergeMessage(cur, res.message));
        else fail();
      } catch {
        fail();
      }
    },
    [socket, matchId],
  );

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    const clientId = newClientId();
    const optimistic: ChatMessage = {
      id: `local-${clientId}`,
      matchId,
      senderId: me,
      receiverId: otherUserId,
      text,
      createdAt: new Date().toISOString(),
      readAt: null,
      clientId,
      status: "sending",
    };
    setMessages((cur) => mergeMessage(cur, optimistic));
    void deliver(text, clientId);
  };

  const retry = useCallback(
    (m: ChatMessage) => {
      setMessages((cur) =>
        cur.map((x) => (x.clientId === m.clientId ? { ...x, status: "sending" as const } : x)),
      );
      void deliver(m.text, m.clientId!);
    },
    [deliver],
  );

  const renderItem = useCallback<ListRenderItem<ChatMessage>>(
    ({ item }) => {
      const mine = item.senderId === me;
      return (
        <View style={[styles.bubbleRow, mine ? styles.rowMine : styles.rowTheirs]}>
          <Pressable
            disabled={item.status !== "failed"}
            onPress={() => retry(item)}
            style={[
              styles.bubble,
              mine ? { backgroundColor: primary } : styles.bubbleTheirs,
              item.status === "sending" && { opacity: 0.6 },
            ]}
          >
            <Text style={mine ? styles.textMine : styles.textTheirs}>{item.text}</Text>
          </Pressable>
          {item.status === "failed" ? (
            <Text style={styles.failed}>Not sent. Tap to retry</Text>
          ) : null}
          {item.id === readId ? <Text style={styles.read}>Read</Text> : null}
        </View>
      );
    },
    [me, readId, retry, primary],
  );

  if (loading) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  if (error && messages.length === 0) {
    return (
      <Centered>
        <Text style={styles.system}>{error}</Text>
        <Button title="Try again" onPress={() => void loadFirstPage()} />
      </Centered>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={headerHeight}
    >
      {!connected ? <Text style={styles.banner}>Reconnecting…</Text> : null}
      <FlatList
        inverted
        data={messages}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListFooterComponent={loadingMore ? LoadingMoreSpinner : null}
        ListEmptyComponent={EmptyChat}
      />
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Message"
          placeholderTextColor={colors.muted}
          multiline
          maxLength={MAX_MESSAGE_LENGTH}
        />
        <Button title="Send" onPress={send} disabled={!draft.trim()} style={styles.sendBtn} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  list: { padding: spacing.md },
  banner: {
    textAlign: "center",
    backgroundColor: colors.chip,
    color: colors.muted,
    paddingVertical: 4,
  },
  system: { color: colors.muted, textAlign: "center", marginBottom: spacing.md },
  bubbleRow: { marginVertical: 3, maxWidth: "80%" },
  rowMine: { alignSelf: "flex-end", alignItems: "flex-end" },
  rowTheirs: { alignSelf: "flex-start", alignItems: "flex-start" },
  bubble: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  bubbleTheirs: { backgroundColor: colors.chip },
  textMine: { color: colors.primaryText, fontSize: 16 },
  textTheirs: { color: colors.text, fontSize: 16 },
  failed: { color: colors.danger, fontSize: 12, marginTop: 2 },
  read: { color: colors.muted, fontSize: 12, marginTop: 2 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
    padding: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 16,
    color: colors.text,
  },
  sendBtn: { minHeight: 40, paddingHorizontal: 16, borderRadius: 20 },
});
