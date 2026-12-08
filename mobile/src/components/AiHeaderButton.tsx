import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { AI_COPY } from "../mode/modeTheme";
import { useTheme } from "../mode/themeContext";

type Nav = { navigate: (screen: string) => void };

/** Compact "Ask AI" chip for a screen header (next to the mode pill). Opens the AI screen for the current mode. */
export function AiHeaderButton() {
  const navigation = useNavigation<Nav>();
  const theme = useTheme();
  const copy = AI_COPY[theme.mode];
  return (
    <Pressable
      testID="ask-ai-button"
      accessibilityRole="button"
      accessibilityLabel="Ask AI"
      accessibilityHint={copy.fabLabel}
      hitSlop={8}
      onPress={() => navigation.navigate("DateIdeas")}
      style={({ pressed }) => [
        styles.btn,
        { borderColor: theme.primary, backgroundColor: theme.tint },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name="sparkles" size={16} color={theme.primary} />
      <Text style={[styles.text, { color: theme.primary }]}>AI</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 8, // same vertical margins as ModePill so the two line up in a row
    marginBottom: 4,
  },
  text: { fontWeight: "800", fontSize: 14 },
});
