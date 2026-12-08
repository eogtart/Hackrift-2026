import { forwardRef, useEffect, useImperativeHandle, useMemo } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import type { DeckCard } from "@hackrift/shared";
import { DeckCardView } from "../components/DeckCardView";
import { colors } from "../theme";
import {
  decideSwipe,
  exitTarget,
  rotationDeg,
  stampOpacity,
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
  const { width: screenWidth } = useWindowDimensions();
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
    transform: [
      { translateX: tx.value },
      { translateY: ty.value },
      { rotate: `${rotationDeg(tx.value, screenWidth)}deg` },
      { scale: 0.94 + 0.06 * lift.value },
    ],
  }));
  const likeStyle = useAnimatedStyle(() => ({
    opacity: stampOpacity(tx.value, screenWidth, "right"),
  }));
  const nopeStyle = useAnimatedStyle(() => ({
    opacity: stampOpacity(tx.value, screenWidth, "left"),
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={active ? "box-none" : "none"}>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.card, cardStyle]}>
          <DeckCardView card={card} />
          <Animated.View style={[styles.stamp, styles.like, likeStyle]} pointerEvents="none">
            <Text style={[styles.stampText, { color: colors.like }]}>LIKE</Text>
          </Animated.View>
          <Animated.View style={[styles.stamp, styles.nope, nopeStyle]} pointerEvents="none">
            <Text style={[styles.stampText, { color: colors.nope }]}>NOPE</Text>
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { flex: 1, alignItems: "center" },
  stamp: {
    position: "absolute",
    top: 36,
    borderWidth: 4,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 4,
    backgroundColor: "rgba(255,255,255,0.8)",
  },
  like: { left: 28, borderColor: colors.like, transform: [{ rotate: "-14deg" }] },
  nope: { right: 28, borderColor: colors.nope, transform: [{ rotate: "14deg" }] },
  stampText: { fontSize: 32, fontWeight: "900", letterSpacing: 2 },
});
