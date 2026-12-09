import { useEffect, useMemo } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useAppWidth } from "../platform/useAppWidth";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

interface PieceSpec {
  color: string;
  size: number;
  dx: number; // horizontal travel
  rise: number; // how high it shoots before gravity wins
  fall: number; // final drop below the burst origin
  spin: number; // degrees
  delay: number;
  round: boolean;
}

const DURATION = 1700;

/** Deterministic spread (golden-ratio fan) with a little jitter from `seed`, so a burst looks random but is testable. */
export function makePieces(
  count: number,
  colors: readonly string[],
  width: number,
  height: number,
  seed = 7,
): PieceSpec[] {
  let s = seed >>> 0;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i / count) * 2 - 1) * (Math.PI * 0.55); // fan upward, +-99 degrees from vertical
    const power = 0.45 + rand() * 0.55;
    return {
      color: colors[i % colors.length]!,
      size: 7 + Math.floor(rand() * 7),
      dx: Math.sin(angle) * width * 0.55 * power + (rand() - 0.5) * 30,
      rise: Math.cos(angle) * height * 0.32 * power + 40,
      fall: height * (0.28 + rand() * 0.2),
      spin: (rand() - 0.5) * 900,
      delay: Math.floor(rand() * 120),
      round: rand() > 0.6,
    };
  });
}

function Piece({ spec, origin }: { spec: PieceSpec; origin: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(
      spec.delay,
      withTiming(1, { duration: DURATION, easing: Easing.out(Easing.quad) }),
    );
  }, [t, spec.delay]);
  const style = useAnimatedStyle(() => {
    const p = t.value;
    // Parabola: shoots up on the way out, gravity pulls it down as p -> 1.
    const y = -spec.rise * (1 - (1 - p) * (1 - p)) + spec.fall * p * p;
    return {
      opacity: p < 0.75 ? 1 : 1 - (p - 0.75) / 0.25,
      transform: [
        { translateX: spec.dx * p },
        { translateY: y },
        { rotate: `${spec.spin * p}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          top: origin,
          left: "50%",
          width: spec.size,
          height: spec.round ? spec.size : spec.size * 1.6,
          borderRadius: spec.round ? spec.size / 2 : 2,
          backgroundColor: spec.color,
        },
        style,
      ]}
    />
  );
}

/** One-shot confetti burst from just above the centre of its parent. Mount it to fire it; it never intercepts touches. */
export function ConfettiBurst({
  colors,
  count = 36,
}: {
  colors: readonly string[];
  count?: number;
}) {
  const { height } = useWindowDimensions();
  const width = useAppWidth();
  const pieces = useMemo(
    () => makePieces(count, colors, width, height),
    [count, colors, width, height],
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pieces.map((spec, i) => (
        <Piece key={i} spec={spec} origin={height * 0.42} />
      ))}
    </View>
  );
}
