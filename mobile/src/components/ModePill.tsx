import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text } from "react-native";
import { useTheme } from "../mode/themeContext";
import { useProfile } from "../profile/ProfileContext";

/**
 * "🤝 Friends Mode" (blue) or "❤️ Dating Mode" (pink): shows which pool you are in, and tapping it switches to the other
 * one (same action as Settings). Dims while the switch is running, and ignores taps until it finishes.
 */
export function ModePill() {
  const theme = useTheme();
  const { toggleMode, isSwitchingMode } = useProfile();
  return (
    <Pressable
      testID="mode-pill-button"
      accessibilityRole="button"
      accessibilityLabel="Switch mode"
      accessibilityHint={`You are in ${theme.label}. Double tap to switch.`}
      accessibilityState={{ disabled: isSwitchingMode, busy: isSwitchingMode }}
      disabled={isSwitchingMode}
      onPress={() => void toggleMode()}
      hitSlop={8}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: theme.tint, borderColor: theme.primary },
        (pressed || isSwitchingMode) && styles.dim,
      ]}
    >
      <Text style={[styles.text, { color: theme.primary }]}>{theme.pillText}</Text>
      <Ionicons name="swap-horizontal" size={16} color={theme.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginTop: 8,
    marginBottom: 4,
  },
  dim: { opacity: 0.55 },
  text: { fontWeight: "800", fontSize: 14 },
});
