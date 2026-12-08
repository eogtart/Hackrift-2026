import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "../mode/themeContext";

/** Compact icon button for the Swipe header; a dot shows while any filter is active. */
export function FiltersButton({ active, onPress }: { active: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      testID="filters-button"
      accessibilityRole="button"
      accessibilityLabel="Filters"
      accessibilityHint={active ? "Filters are on" : "Filter who you see"}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        { borderColor: theme.primary, backgroundColor: theme.tint },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name="options-outline" size={18} color={theme.primary} />
      {active ? (
        <View
          testID="filters-active-dot"
          style={[styles.dot, { backgroundColor: theme.primary }]}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 38,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderRadius: 999,
    marginTop: 8, // same vertical margins as the mode pill and the AI chip
    marginBottom: 4,
  },
  dot: {
    position: "absolute",
    top: -2,
    right: -2,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
});
