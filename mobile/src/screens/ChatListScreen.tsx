import { Ionicons } from "@expo/vector-icons";
import { useCallback, useMemo } from "react";
import {
  FlatList,
  Image,
  type ListRenderItem,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { MatchSummaryDto } from "@hackrift/shared";
import { chatTargetFromMatch, formatChatTime } from "../chat/chatLogic";
import { useChatStore } from "../chat/ChatStore";
import { useMatchActions } from "../chat/MatchActionsContext";
import { AiFab } from "../components/AiFab";
import { ChatListSkeleton } from "../components/Skeleton";
import { DefaultAvatar } from "../components/DefaultAvatar";
import { Button, Centered } from "../components/ui";
import { MatchModeBadge } from "../components/MatchModeBadge";
import { ModePill } from "../components/ModePill";
import { useTheme } from "../mode/themeContext";
import { colors, spacing } from "../theme";

type Nav = {
  navigate: (screen: string, params?: object) => void;
  getParent: () => { navigate: (s: string) => void } | undefined;
};

function Avatar({ match }: { match: MatchSummaryDto }) {
  return match.user.photo ? (
    <Image source={{ uri: match.user.photo }} style={styles.avatar} />
  ) : (
    <DefaultAvatar gender={match.user.gender} size={56} />
  );
}

const keyExtractor = (m: MatchSummaryDto) => m.id;
const EMPTY_CONTENT = { flex: 1 } as const;

export function ChatListScreen() {
  const { primary } = useTheme();
  const navigation = useNavigation<Nav>();
  const { matches, loading, error, refresh } = useChatStore();
  const { openMenu } = useMatchActions();

  // New matches have no live event, so refetch whenever the list comes into view.
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const openRoom = useCallback(
    (item: MatchSummaryDto) => navigation.navigate("ChatRoom", chatTargetFromMatch(item)),
    [navigation],
  );
  const openOptions = useCallback(
    (item: MatchSummaryDto) =>
      openMenu({
        matchId: item.id,
        name: item.user.displayName,
        matchMode: item.mode,
        label: item.label,
      }),
    [openMenu],
  );
  const onRefresh = useCallback(() => void refresh(), [refresh]);
  const refreshControl = useMemo(
    () => <RefreshControl refreshing={false} onRefresh={onRefresh} />,
    [onRefresh],
  );
  const EmptyList = useCallback(
    () => (
      <Centered>
        <Text style={styles.emptyTitle}>No matches yet. Go swipe!</Text>
        <Button title="Start swiping" onPress={() => navigation.getParent()?.navigate("Swipe")} />
      </Centered>
    ),
    [navigation],
  );
  const renderItem = useCallback<ListRenderItem<MatchSummaryDto>>(
    ({ item }) => (
      <Pressable
        accessibilityRole="button"
        style={styles.row}
        onPress={() => openRoom(item)}
        onLongPress={() => openOptions(item)}
      >
        <Avatar match={item} />
        <View style={styles.body}>
          <View style={styles.line}>
            <View style={styles.nameWrap}>
              <Text style={styles.name} numberOfLines={1}>
                {item.user.displayName}
              </Text>
              <MatchModeBadge mode={item.mode} label={item.label} />
            </View>
            <Text style={styles.time}>{formatChatTime(item.lastMessageAt ?? item.createdAt)}</Text>
          </View>
          {item.user.university ? <Text style={styles.uni}>{item.user.university}</Text> : null}
          <View style={styles.line}>
            <Text
              style={[styles.preview, item.unreadCount > 0 && styles.previewUnread]}
              numberOfLines={1}
            >
              {item.lastMessagePreview ?? "You matched! Say hi."}
            </Text>
            {item.unreadCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: primary }]}>
                <Text style={styles.badgeText}>
                  {item.unreadCount > 99 ? "99+" : item.unreadCount}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <Pressable
          testID={`match-options-${item.id}`}
          accessibilityRole="button"
          accessibilityLabel={`More options for ${item.user.displayName}`}
          hitSlop={8}
          onPress={() => openOptions(item)}
          style={styles.more}
        >
          <Ionicons name="ellipsis-vertical" size={20} color={colors.muted} />
        </Pressable>
      </Pressable>
    ),
    [openRoom, openOptions, primary],
  );

  if (loading && matches.length === 0) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ModePill />
        <Text style={styles.title}>Chats</Text>
        <ChatListSkeleton />
      </SafeAreaView>
    );
  }
  if (error && matches.length === 0) {
    return (
      <Centered>
        <Text style={styles.empty}>{error}</Text>
        <Button title="Try again" onPress={() => void refresh()} />
      </Centered>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ModePill />
      <Text style={styles.title}>Chats</Text>
      <FlatList
        data={matches}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        contentContainerStyle={matches.length === 0 ? EMPTY_CONTENT : undefined}
        refreshControl={refreshControl}
        ListEmptyComponent={EmptyList}
      />
      <AiFab />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  nameWrap: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, flex: 1 },
  safe: { flex: 1, backgroundColor: colors.bg },
  title: {
    fontSize: 26,
    fontWeight: "800",
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  row: {
    flexDirection: "row",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    gap: spacing.md,
    alignItems: "center",
  },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.chip },
  body: { flex: 1 },
  more: { padding: 6, marginRight: -6 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  name: { flexShrink: 1, fontSize: 17, fontWeight: "700", color: colors.text },
  time: { fontSize: 12, color: colors.muted },
  uni: { fontSize: 12, color: colors.muted },
  preview: { flex: 1, fontSize: 14, color: colors.muted, marginTop: 2 },
  previewUnread: { color: colors.text, fontWeight: "700" },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  badgeText: { color: colors.primaryText, fontSize: 12, fontWeight: "700" },
  empty: { color: colors.muted, textAlign: "center", marginBottom: spacing.md },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
    marginBottom: spacing.md,
    textAlign: "center",
  },
});
