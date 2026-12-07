import { StyleSheet, Text } from "react-native";
import { Centered } from "../components/ui";
import { colors } from "../theme";

/** Chat arrives in a later phase; the tab is visible but disabled (see RootNavigator). */
export function ChatPlaceholderScreen() {
  return (
    <Centered>
      <Text style={styles.text}>Chat is coming soon.</Text>
    </Centered>
  );
}
const styles = StyleSheet.create({ text: { color: colors.muted, fontSize: 16 } });
