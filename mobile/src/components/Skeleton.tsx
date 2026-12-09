import { useEffect } from "react";
import { StyleSheet, View, type DimensionValue, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useAppWidth } from "../platform/useAppWidth";
import { colors, spacing } from "../theme";

const PULSE_MS = 800;

/** A grey placeholder block that pulses. All boxes on screen pulse from the same start, so they breathe together. */
export function SkeletonBox({
  width = "100%",
  height,
  radius = 8,
  style,
}: {
  width?: DimensionValue;
  height: number;
  radius?: number;
  style?: ViewStyle;
}) {
  const pulse = useSharedValue(0);
  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: PULSE_MS, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [pulse]);
  const animated = useAnimatedStyle(() => ({ opacity: 0.45 + 0.55 * pulse.value }));
  return (
    <Animated.View
      style={[{ width, height, borderRadius: radius, backgroundColor: "#e4e4ea" }, animated, style]}
    />
  );
}

/** Same geometry as SwipeCard / DeckCardView: bordered card, inset photo (1.1 x width), name, meta, bio, tags. */
export function SwipeDeckSkeleton() {
  const width = useAppWidth();
  const photoWidth = width - spacing.md * 2 - 2 - spacing.sm * 2;
  return (
    <View
      style={styles.deck}
      accessibilityLabel="Loading profiles"
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.card, { width: width - spacing.md * 2 }]}>
        <SkeletonBox
          width={photoWidth}
          height={photoWidth * 1.1}
          radius={14}
          style={{ margin: spacing.sm }}
        />
        <View style={styles.cardBody}>
          <SkeletonBox width="60%" height={26} />
          <SkeletonBox width="80%" height={14} />
          <SkeletonBox height={14} style={{ marginTop: spacing.sm }} />
          <View style={styles.tags}>
            <SkeletonBox width={70} height={26} radius={14} />
            <SkeletonBox width={90} height={26} radius={14} />
            <SkeletonBox width={60} height={26} radius={14} />
          </View>
        </View>
      </View>
      <View style={styles.actions}>
        <SkeletonBox height={48} radius={12} style={{ flex: 1 }} />
        <SkeletonBox height={48} radius={12} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

/** Same geometry as a ChatListScreen row: 56px avatar, name + time line, university, preview. */
export function ChatRowSkeleton() {
  return (
    <View style={styles.row}>
      <SkeletonBox width={56} height={56} radius={28} />
      <View style={styles.rowBody}>
        <View style={styles.rowLine}>
          <SkeletonBox width="45%" height={16} />
          <SkeletonBox width={36} height={12} />
        </View>
        <SkeletonBox width="30%" height={12} />
        <SkeletonBox width="75%" height={14} />
      </View>
    </View>
  );
}

export function ChatListSkeleton({ rows = 7 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Loading chats" accessibilityLiveRegion="polite">
      {Array.from({ length: rows }, (_, i) => (
        <ChatRowSkeleton key={i} />
      ))}
    </View>
  );
}

/** Same geometry as PlaceCardView: left accent border, name + category pill, meta line, description. */
export function PlaceCardSkeleton() {
  return (
    <View style={styles.place}>
      <View style={styles.rowLine}>
        <SkeletonBox width="55%" height={18} />
        <SkeletonBox width={70} height={20} radius={10} />
      </View>
      <SkeletonBox width="40%" height={13} />
      <SkeletonBox height={14} style={{ marginTop: spacing.xs }} />
      <SkeletonBox width="85%" height={14} />
    </View>
  );
}

export function PlaceListSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <View
      style={styles.places}
      accessibilityLabel="AI is thinking"
      accessibilityLiveRegion="polite"
    >
      {Array.from({ length: cards }, (_, i) => (
        <PlaceCardSkeleton key={i} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  deck: { flex: 1 },
  card: {
    flex: 1,
    alignSelf: "center",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    backgroundColor: colors.bg,
  },
  cardBody: { padding: spacing.md, gap: spacing.sm },
  tags: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  actions: { flexDirection: "row", gap: spacing.md, padding: spacing.md },
  row: {
    flexDirection: "row",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    gap: spacing.md,
    alignItems: "center",
  },
  rowBody: { flex: 1, gap: 6 },
  rowLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  places: { gap: spacing.md },
  place: {
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.aiSoft,
    borderRadius: 12,
    padding: spacing.md,
    backgroundColor: colors.bg,
    gap: spacing.xs,
  },
});
