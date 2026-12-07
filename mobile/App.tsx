import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";

// App shell only: navigation and screens are added in later phases.
export default function App() {
  return (
    <View style={styles.root}>
      <Text>Hackrift</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center" },
});
