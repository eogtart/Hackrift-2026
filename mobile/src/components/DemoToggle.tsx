import { StyleSheet, Switch, Text, View } from "react-native";
import { colors } from "../theme";

/** The small "Demo Mode" switch in the planner's header: on = hardcoded answers after a short fake "thinking". */
export function DemoToggle({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <View style={styles.row} testID="demo-toggle">
      <Text style={styles.label}>Demo Mode</Text>
      <Switch
        accessibilityLabel="Demo Mode"
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.ai, false: colors.border }}
        thumbColor="#FFFFFF"
        // react-native-web draws the "on" thumb with its own prop (teal by default)
        {...({ activeThumbColor: "#FFFFFF" } as object)}
        style={styles.switch}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  label: { fontSize: 12, fontWeight: "700", color: colors.ai },
  switch: { transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] },
});
