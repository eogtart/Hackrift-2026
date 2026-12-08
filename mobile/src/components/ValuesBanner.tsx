import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../mode/themeContext";
import { colors, spacing } from "../theme";

/** Prompt to take the values interview. Dismissible; the Profile screen always offers the interview as well. */
export function ValuesBanner({
  onStart,
  onDismiss,
}: {
  onStart: () => void;
  onDismiss: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.banner, { backgroundColor: theme.primary }]}>
      <Pressable style={styles.main} onPress={onStart} accessibilityRole="button">
        <Text style={styles.title}>Take the Values Interview</Text>
        <Text style={styles.sub}>
          5 short questions. Your deck is then ranked by how well your values match.
        </Text>
      </Pressable>
      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        hitSlop={12}
        style={styles.close}
      >
        <Text style={styles.closeText}>✕</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: 14,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
  },
  main: { flex: 1 },
  title: { color: colors.primaryText, fontWeight: "800", fontSize: 15 },
  sub: { color: colors.primaryText, fontSize: 12, opacity: 0.9, marginTop: 2 },
  close: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  closeText: { color: colors.primaryText, fontSize: 16, fontWeight: "700" },
});
