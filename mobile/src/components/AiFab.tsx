import { Pressable, StyleSheet, Text } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { AI_COPY } from "../mode/modeTheme";
import { useTheme } from "../mode/themeContext";
import { colors } from "../theme";

type Nav = { navigate: (screen: string) => void };

/** Floating "Ask AI" button; opens the AI screen (hangout and study spots or date ideas, by mode) from any tab. */
export function AiFab() {
  const navigation = useNavigation<Nav>();
  const copy = AI_COPY[useTheme().mode];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy.fabLabel}
      onPress={() => navigation.navigate("DateIdeas")}
      style={({ pressed }) => [styles.fab, pressed && { opacity: 0.85 }]}
    >
      <Text style={styles.text}>✨ Ask AI</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: 16,
    bottom: 16,
    backgroundColor: colors.ai,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  text: { color: colors.primaryText, fontWeight: "800", fontSize: 15 },
});
