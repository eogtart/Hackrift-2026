import { forwardRef, useEffect, useImperativeHandle, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import type { DeckCard } from "@hackrift/shared";
import { DeckCardView } from "../components/DeckCardView";
import { useTheme } from "../mode/themeContext";
import { useAppWidth } from "../platform/useAppWidth";
import { colors, spacing } from "../theme";
import {
  decideSwipe,
  exitTarget,
  rotationDeg,
  stampOpacity,
  swipeTintColors,
  badgeScale,
  tintInputRange,
  type SwipeDirection,
} from "./swipeGesture";

export interface SwipeCardHandle {
  /** Same animated exit as a drag (used by the Pass / Like buttons). */
  swipe: (direction: SwipeDirection) => void;
  /** Spring back to the centre, e.g. when the swipe request failed and the card is still on top. */
  reset: () => void;
}

interface Props {
  card: DeckCard;
  /** The top card. Cards underneath are shown smaller and ignore touches. */
  active: boolean;
  /** False while a request is running or the weekly quota is used up: the card cannot be dragged. */
  enabled: boolean;
  /** Called once, after the exit animation has finished. */
  onSwiped: (direction: SwipeDirection) => void;
}

const EXIT_SPRING = {
  damping: 22,
  stiffness: 170,
  mass: 0.9,
  overshootClamping: true, // fly off, never bounce back into view
  restDisplacementThreshold: 2,
  restSpeedThreshold: 60,
} as const;
const RETURN_SPRING = { damping: 14, stiffness: 160, mass: 0.8 } as const;

export const SwipeCard = forwardRef<SwipeCardHandle, Props>(function SwipeCard(
  { card, active, enabled, onSwiped },
  ref,
) {
  const screenWidth = useAppWidth();
  const { mode, primary } = useTheme();
  // Friends mode: dragging right tints the card Friends Blue; dating keeps the green like.
  const tint = swipeTintColors(mode);
  const likeColor = mode === "friends" ? primary : colors.like;
  const cardWidth = screenWidth - spacing.md * 2;
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const exiting = useSharedValue(false);
  const lift = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    lift.value = withSpring(active ? 1 : 0, RETURN_SPRING);
  }, [active, lift]);

  // Callable from the UI thread (gesture) and from JS (buttons).
  const exit = (direction: SwipeDirection, velocity: number) => {
    "worklet";
    if (exiting.value) return;
    exiting.value = true;
    tx.value = withSpring(
      exitTarget(direction, screenWidth),
      { ...EXIT_SPRING, velocity },
      (finished) => {
        if (finished) runOnJS(onSwiped)(direction);
      },
    );
  };
  const springBack = () => {
    "worklet";
    exiting.value = false;
    tx.value = withSpring(0, RETURN_SPRING);
    ty.value = withSpring(0, RETURN_SPRING);
  };

  useImperativeHandle(ref, () => ({
    swipe: (direction) => exit(direction, 0),
    reset: () => springBack(),
  }));

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(active && enabled)
        .activeOffsetX([-12, 12]) // horizontal intent only...
        .failOffsetY([-24, 24]) // ...so the card body can still scroll vertically
        .onUpdate((e) => {
          if (exiting.value) return;
          tx.value = e.translationX;
          ty.value = e.translationY * 0.15;
        })
        .onEnd((e) => {
          if (exiting.value) return;
          const direction = decideSwipe(e.translationX, e.velocityX, screenWidth);
          if (direction) exit(direction, e.velocityX);
          else springBack();
        }),
    // exit/springBack close over stable shared values and props only
    [active, enabled, screenWidth, onSwiped],
  );

  const cardStyle = useAnimatedStyle(() => ({
    // The whole card surface shifts: soft red dragging left, white at rest, soft blue (friends) or green (dating) dragging right.
    backgroundColor: interpolateColor(tx.value, tintInputRange(screenWidth), [...tint]),
    transform: [
      { translateX: tx.value },
      { translateY: ty.value },
      { rotate: `${rotationDeg(tx.value, screenWidth)}deg` },
      { scale: 0.94 + 0.06 * lift.value },
    ],
  }));
  // Icon badges (no text): fade in with the drag, fully visible at the commit threshold.
  const likeBadge = useAnimatedStyle(() => {
    const o = stampOpacity(tx.value, screenWidth, "right");
    return { opacity: o, transform: [{ scale: badgeScale(o) }] };
  });
  const nopeBadge = useAnimatedStyle(() => {
    const o = stampOpacity(tx.value, screenWidth, "left");
    return { opacity: o, transform: [{ scale: badgeScale(o) }] };
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={active ? "box-none" : "none"}>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.card, { width: cardWidth }, cardStyle]}>
          <DeckCardView card={card} />
          {card.alreadyLiked ? (
            <View style={styles.likedPill} pointerEvents="none">
              <Text style={styles.likedPillText}>You already liked them</Text>
            </View>
          ) : null}
          {/* Only the top card has drag badges. They live in one clipped, non-touchable overlay above the photo. */}
          {active ? (
            <View style={styles.overlay} pointerEvents="none">
              <Animated.View
                style={[styles.badge, styles.likeBadge, { borderColor: likeColor }, likeBadge]}
                accessibilityElementsHidden
              >
                <Text style={[styles.badgeIcon, { color: likeColor }]}>✓</Text>
              </Animated.View>
              <Animated.View
                style={[styles.badge, styles.nopeBadge, nopeBadge]}
                accessibilityElementsHidden
              >
                <Text style={[styles.badgeIcon, { color: colors.nope }]}>✕</Text>
              </Animated.View>
            </View>
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    flex: 1,
    alignSelf: "center",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  likedPill: {
    position: "absolute",
    top: 10,
    alignSelf: "center",
    zIndex: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  likedPillText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  // Clipped to the card and drawn above the photo (zIndex), never intercepting touches.
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 5, overflow: "hidden" },
  // No elevation: on Android an elevated view keeps its outline/shadow even at opacity 0.
  badge: {
    position: "absolute",
    top: 22,
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  likeBadge: { left: 22, borderColor: colors.like },
  nopeBadge: { right: 22, borderColor: colors.nope },
  badgeIcon: { fontSize: 24, fontWeight: "900" },
});
