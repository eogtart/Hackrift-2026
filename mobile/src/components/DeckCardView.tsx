import { useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import type { DeckCard } from "@hackrift/shared";
import { colors, spacing } from "../theme";

export function DeckCardView({ card }: { card: DeckCard }) {
  const { width } = useWindowDimensions();
  const cardWidth = width - spacing.md * 2;
  const [page, setPage] = useState(0);
  const last = card.photos.length - 1;

  return (
    <ScrollView style={[styles.card, { width: cardWidth }]} showsVerticalScrollIndicator={false}>
      <View>
        {/* Photos change by tapping the right/left half. A horizontal ScrollView here would compete with the drag-to-swipe gesture. */}
        <Image
          source={{ uri: card.photos[page] }}
          style={{ width: cardWidth, height: cardWidth * 1.15 }}
          resizeMode="cover"
        />
        {last > 0 ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <View style={styles.tapRow}>
              <Pressable
                accessibilityLabel="Previous photo"
                style={styles.tapZone}
                onPress={() => setPage((p) => Math.max(0, p - 1))}
              />
              <Pressable
                accessibilityLabel="Next photo"
                style={styles.tapZone}
                onPress={() => setPage((p) => Math.min(last, p + 1))}
              />
            </View>
          </View>
        ) : null}
        {last > 0 ? (
          <View style={styles.dots} pointerEvents="none">
            {card.photos.map((uri, i) => (
              <View key={uri} style={[styles.dot, i === page && styles.dotActive]} />
            ))}
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text style={styles.name}>
          {card.displayName}, {card.age}
        </Text>
        <Text style={styles.meta}>
          {card.university}
          {card.course ? ` · ${card.course}` : ""}
          {card.yearOfStudy ? ` · Year ${card.yearOfStudy}` : ""}
        </Text>
        {card.bio ? <Text style={styles.bio}>{card.bio}</Text> : null}
        {card.interests.length ? (
          <View style={styles.tags}>
            {card.interests.map((i) => (
              <View key={i} style={styles.tag}>
                <Text style={styles.tagText}>{i}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: "center",
    borderRadius: 18,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  tapRow: { flex: 1, flexDirection: "row" },
  tapZone: { flex: 1 },
  dots: {
    position: "absolute",
    top: spacing.sm,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.5)" },
  dotActive: { backgroundColor: "#fff" },
  body: { padding: spacing.md },
  name: { fontSize: 24, fontWeight: "800", color: colors.text },
  meta: { fontSize: 14, color: colors.muted, marginTop: 2 },
  bio: { fontSize: 15, color: colors.text, marginTop: spacing.sm },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.md },
  tag: {
    backgroundColor: colors.chip,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagText: { fontSize: 13, color: colors.text },
});
