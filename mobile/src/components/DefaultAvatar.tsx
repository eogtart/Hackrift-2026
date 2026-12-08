import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { Gender } from "@hackrift/shared";

type IconName = keyof typeof Ionicons.glyphMap;

/** Silhouette for a gender: man, woman, or a neutral person for everyone else (or an unknown gender). */
export const avatarIconFor = (gender: Gender | string | null | undefined): IconName =>
  gender === "male" ? "man" : gender === "female" ? "woman" : "person";

/**
 * What stands in for a profile photo when someone has none: a light grey surface with a silhouette. Circular by
 * default (a number `size` makes a `size` x `size` circle); pass `shape="fill"` for a full-width rectangle that takes
 * its size from `style`, e.g. a swipe card's photo area.
 */
export function DefaultAvatar({
  gender,
  size = 56,
  shape = "circle",
  style,
}: {
  gender?: Gender | string | null;
  size?: number;
  shape?: "circle" | "fill";
  style?: StyleProp<ViewStyle>;
}) {
  const circle = shape === "circle";
  return (
    <View
      testID="default-avatar"
      accessibilityLabel="No photo"
      accessibilityRole="image"
      style={[
        styles.base,
        circle ? { width: size, height: size, borderRadius: size / 2 } : null,
        style,
      ]}
    >
      <Ionicons
        name={avatarIconFor(gender)}
        size={circle ? Math.round(size * 0.62) : size}
        color="#B4B4BF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: "#EDEDF1",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
