import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewToken,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, type RouteProp } from "@react-navigation/native";
import type { MatchProfileResponse } from "@hackrift/shared";
import { isApiError } from "../api/client";
import { matchApi } from "../api/endpoints";
import { DefaultAvatar } from "../components/DefaultAvatar";
import { MatchModeBadge } from "../components/MatchModeBadge";
import { SkeletonBox } from "../components/Skeleton";
import { Button, Centered } from "../components/ui";
import { matchBadgeText } from "../interview/interviewLogic";
import { themeFor } from "../mode/modeTheme";
import { useMatchMode } from "../mode/useMatchMode";
import {
  pickMatchMode,
  profileLoadError,
  profileSubtitle,
  type ViewProfileParams,
} from "../profile/viewProfileLogic";
import { useAppWidth } from "../platform/useAppWidth";
import { colors, spacing } from "../theme";

type Route = RouteProp<{ ViewProfile: ViewProfileParams }, "ViewProfile">;

// Index keys: a photo can be a very long data URI, which would make a very long key.
const keyExtractor = (_uri: string, i: number) => String(i);
const VIEWABILITY = { itemVisiblePercentThreshold: 60 } as const;

/** The chat partner's full profile, coloured by the MATCH's mode (Friends blue / Dating pink), not the viewer's. */
export function ViewProfileScreen({ route }: { route: Route }) {
  const { matchId, matchMode } = route.params;
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const width = useAppWidth();
  const [data, setData] = useState<MatchProfileResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  // Server answer first (immutable), then the route's mode, then the chat list's copy, then the viewer's own mode.
  const known = useMatchMode(matchId, matchMode);
  const mode = pickMatchMode(matchMode, data) ?? known;
  const theme = themeFor(mode);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await matchApi.profile(matchId));
    } catch (e) {
      setError(profileLoadError(isApiError(e) ? e : null));
    }
  }, [matchId]);
  useEffect(() => {
    void load();
  }, [load]);

  const onViewable = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0]?.index;
    if (typeof first === "number") setPage(first);
  }, []);

  const back = (
    <Pressable
      testID="view-profile-back"
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={8}
      onPress={() => navigation.goBack()}
      style={[styles.back, { top: insets.top + spacing.sm }]}
    >
      <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
    </Pressable>
  );

  if (error) {
    return (
      <View style={styles.safe}>
        <Centered>
          <Text style={styles.error}>{error}</Text>
          <Button title="Try again" color={theme.primary} onPress={() => void load()} />
        </Centered>
        {back}
      </View>
    );
  }
  if (!data) {
    return (
      <View style={styles.safe}>
        <SkeletonBox width={width} height={width * 1.1} radius={0} />
        <View style={styles.body}>
          <SkeletonBox width="55%" height={28} />
          <SkeletonBox width="75%" height={14} />
          <SkeletonBox height={14} style={{ marginTop: spacing.sm }} />
          <SkeletonBox width="80%" height={14} />
        </View>
        {back}
      </View>
    );
  }

  const { profile } = data;
  return (
    <View style={styles.safe}>
      <ScrollView showsVerticalScrollIndicator={false} testID="view-profile-scroll">
        <View>
          {profile.photos.length > 0 ? (
            <FlatList
              data={profile.photos}
              keyExtractor={keyExtractor}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onViewableItemsChanged={onViewable}
              viewabilityConfig={VIEWABILITY}
              renderItem={({ item }) => (
                <Image
                  source={{ uri: item }}
                  style={{ width, height: width * 1.1, backgroundColor: colors.chip }}
                  resizeMode="cover"
                />
              )}
            />
          ) : (
            <DefaultAvatar
              gender={profile.gender}
              shape="fill"
              size={width * 0.5}
              style={{ width, height: width * 1.1 }}
            />
          )}
          {profile.photos.length > 1 ? (
            <View style={styles.dots} pointerEvents="none">
              {profile.photos.map((_uri, i) => (
                <View
                  key={i}
                  style={[styles.dot, i === page && { backgroundColor: theme.primary }]}
                />
              ))}
            </View>
          ) : null}
          {typeof data.compatibilityScore === "number" ? (
            <View
              style={[styles.score, { backgroundColor: theme.primary }]}
              accessibilityLabel={matchBadgeText(data.compatibilityScore)}
            >
              <Text style={styles.scoreText}>{matchBadgeText(data.compatibilityScore)}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.body}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={2}>
              {profile.displayName}, {profile.age}
            </Text>
            <MatchModeBadge mode={mode} />
          </View>
          <Text style={styles.meta}>{profileSubtitle(profile)}</Text>
          {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
          {profile.interests.length ? (
            <View style={styles.tags}>
              {profile.interests.map((i) => (
                <View
                  key={i}
                  style={[styles.tag, { backgroundColor: theme.tint, borderColor: theme.primary }]}
                >
                  <Text style={[styles.tagText, { color: theme.primary }]}>{i}</Text>
                </View>
              ))}
            </View>
          ) : null}
          <Button
            title="Back to chat"
            variant="outline"
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          />
        </View>
      </ScrollView>
      {back}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  back: {
    position: "absolute",
    left: spacing.md,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  dots: {
    position: "absolute",
    top: 56,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.6)" },
  score: {
    position: "absolute",
    right: spacing.md,
    bottom: spacing.md,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  scoreText: { color: "#FFFFFF", fontWeight: "800", fontSize: 13 },
  body: { padding: spacing.md, gap: spacing.sm },
  nameRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" },
  name: { fontSize: 26, fontWeight: "800", color: colors.text, flexShrink: 1 },
  meta: { fontSize: 15, color: colors.muted },
  bio: { fontSize: 16, color: colors.text, lineHeight: 22, marginTop: spacing.sm },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
  tag: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  tagText: { fontSize: 13, fontWeight: "700" },
  backBtn: { marginTop: spacing.lg },
  error: { color: colors.muted, textAlign: "center", marginBottom: spacing.md },
});
