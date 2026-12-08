import { StyleSheet, Text, View } from "react-native";
import type { Mode } from "@hackrift/shared";
import { themeFor } from "../mode/modeTheme";
import { shortBadgeText } from "../mode/modeTheme";

/** Compact "🤝 Friends" / "❤️ Dating" pill, coloured by the MATCH's mode (not the user's current one). */
export function MatchModeBadge({ mode }: { mode: Mode }) {
  const t = themeFor(mode);
  return (
    <View
      accessibilityLabel={`Matched in ${t.label}`}
      style={[styles.pill, { backgroundColor: t.tint, borderColor: t.primary }]}
    >
      <Text style={[styles.text, { color: t.primary }]}>{shortBadgeText(mode)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  text: { fontSize: 11, fontWeight: "800" },
});
