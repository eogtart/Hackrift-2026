import { StyleSheet, Text, View } from "react-native";
import type { Mode } from "@hackrift/shared";
import { themeFor } from "../mode/modeTheme";
import { badgeEmoji } from "../mode/modeTheme";

/** Compact "🤝 Friends" / "❤️ Dating" pill, coloured by the MATCH's mode (not the user's current one). */
export function MatchModeBadge({ mode, label }: { mode: Mode; label?: string }) {
  const t = themeFor(mode);
  return (
    <View
      accessibilityLabel={`${label ?? t.label} chat, matched in ${t.label}`}
      style={[styles.pill, { backgroundColor: t.tint, borderColor: t.primary }]}
    >
      <Text
        style={[styles.text, { color: t.primary }]}
      >{`${badgeEmoji(mode)} ${label ?? (mode === "friends" ? "Friend" : "Dating")}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  text: { fontSize: 11, fontWeight: "800" },
});
