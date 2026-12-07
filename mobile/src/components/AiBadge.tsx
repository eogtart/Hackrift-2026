import { StyleSheet, Text, View } from "react-native";
import { colors } from "../theme";

/** Small "AI" marker so generated content is always labelled as such. */
export function AiBadge() {
  return (
    <View style={styles.badge} accessibilityLabel="AI generated">
      <Text style={styles.text}>AI</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    backgroundColor: colors.ai,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  text: { color: colors.primaryText, fontSize: 11, fontWeight: "800", letterSpacing: 0.5 },
});
