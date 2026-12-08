import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../mode/themeContext";

/** "🤝 Friends Mode" (blue) or "❤️ Dating Mode" (pink): always shows which pool you are in. */
export function ModePill() {
  const theme = useTheme();
  return (
    <View
      accessibilityLabel={`You are in ${theme.label}`}
      style={[styles.pill, { backgroundColor: theme.tint, borderColor: theme.primary }]}
    >
      <Text style={[styles.text, { color: theme.primary }]}>{theme.pillText}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "center",
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 6,
    marginTop: 8,
    marginBottom: 4,
  },
  text: { fontWeight: "800", fontSize: 14 },
});
