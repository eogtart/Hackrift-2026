import { StyleSheet, Text, View } from "react-native";
import type { PlaceCard } from "@hackrift/shared";
import { colors, spacing } from "../theme";
import { labelize } from "./ui";

export function PlaceCardView({ place }: { place: PlaceCard }) {
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Text style={styles.name}>{place.name}</Text>
        <View style={styles.pill}>
          <Text style={styles.pillText}>{labelize(place.category)}</Text>
        </View>
      </View>
      <Text style={styles.meta}>
        {place.neighborhood} · {place.priceRange}
      </Text>
      <Text style={styles.desc}>{place.description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.ai,
    borderRadius: 12,
    padding: spacing.md,
    backgroundColor: colors.bg,
    gap: spacing.xs,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  name: { flex: 1, fontSize: 17, fontWeight: "700", color: colors.text },
  pill: {
    backgroundColor: colors.aiSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pillText: { color: colors.ai, fontSize: 12, fontWeight: "700" },
  meta: { color: colors.muted, fontSize: 13 },
  desc: { color: colors.text, fontSize: 14, lineHeight: 20, marginTop: spacing.xs },
});
