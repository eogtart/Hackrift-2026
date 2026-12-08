import { StyleSheet, Text, View } from "react-native";
import type { Mode } from "@hackrift/shared";
import { getChatLabelBadge } from "../utils/chatLabelTheme";

/**
 * A chat's label as a pill: preset emoji and colour ("📚 Study Buddy" in green), or the user's own text in the chat
 * mode's colour. One component for the chat list and the chat header so both always look the same.
 */
export function ChatLabelPill({ label, mode }: { label?: string | null; mode: Mode }) {
  const b = getChatLabelBadge(label, mode);
  return (
    <View
      accessibilityLabel={`${b.text} chat`}
      style={[styles.pill, { backgroundColor: b.backgroundColor, borderColor: b.borderColor }]}
    >
      <Text style={[styles.text, { color: b.textColor }]} numberOfLines={1}>
        {b.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    flexShrink: 1,
  },
  text: { fontSize: 11, fontWeight: "800" },
});
