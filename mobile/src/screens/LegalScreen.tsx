import { ScrollView, StyleSheet, Text } from "react-native";
import { useRoute, type RouteProp } from "@react-navigation/native";
import { LEGAL, type LegalKind } from "../legal/legalContent";
import { colors, spacing } from "../theme";

export function LegalScreen() {
  const { params } = useRoute<RouteProp<{ Legal: { kind: LegalKind } }, "Legal">>();
  const doc = LEGAL[params?.kind === "terms" ? "terms" : "privacy"];
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container}>
      <Text style={styles.title} accessibilityRole="header">
        {doc.title}
      </Text>
      {doc.sections.map((s) => (
        <Text key={s.heading} style={styles.body}>
          <Text style={styles.heading}>{s.heading + "\n"}</Text>
          {s.body}
          {"\n\n"}
        </Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.md, paddingBottom: spacing.lg * 2 },
  title: { fontSize: 24, fontWeight: "800", color: colors.text, marginBottom: spacing.md },
  heading: { fontSize: 16, fontWeight: "700", color: colors.text },
  body: { fontSize: 15, lineHeight: 22, color: colors.text },
});
