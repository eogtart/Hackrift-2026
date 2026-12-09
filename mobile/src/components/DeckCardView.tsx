import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { formatYearOfStudy, type DeckCard } from "@hackrift/shared";
import { DefaultAvatar } from "./DefaultAvatar";
import { matchBadgeText } from "../interview/interviewLogic";
import { useTheme } from "../mode/themeContext";
import { useAppWidth } from "../platform/useAppWidth";
import { colors, spacing } from "../theme";

export function DeckCardView({ card }: { card: DeckCard }) {
  const width = useAppWidth();
  const theme = useTheme();
  // card width minus the card border and the photo's inset on both sides
  const photoWidth = width - spacing.md * 2 - 2 - spacing.sm * 2;
  const [page, setPage] = useState(0);
  const last = card.photos.length - 1;

  return (
    <ScrollView style={styles.card} showsVerticalScrollIndicator={false}>
      {/* The photo sits in its own rounded, clipped wrapper above the card surface, which is tinted by SwipeCard. */}
      <View style={styles.photoWrap}>
        {/* Photos change by tapping the right/left half. A horizontal ScrollView here would compete with the drag-to-swipe gesture. */}
        {card.photos.length > 0 ? (
          <Image
            source={{ uri: card.photos[page] }}
            style={{ width: photoWidth, height: photoWidth * 1.1, borderRadius: 14 }}
            resizeMode="cover"
          />
        ) : (
          <DefaultAvatar
            gender={card.gender}
            shape="fill"
            size={photoWidth * 0.55}
            style={{ width: photoWidth, height: photoWidth * 1.1, borderRadius: 14 }}
          />
        )}
        {/* Bottom scrim so the white name / age / university stay readable on any photo. Not touchable. */}
        <LinearGradient
          colors={["transparent", "rgba(0,0,0,0.75)"]}
          style={styles.scrim}
          pointerEvents="none"
        />
        <View style={styles.caption} pointerEvents="none">
          <Text style={styles.name} numberOfLines={1}>
            {card.displayName}, {card.age}
          </Text>
          <Text style={styles.meta} numberOfLines={2}>
            {card.university}
            {card.course ? ` · ${card.course}` : ""}
            {card.yearOfStudy ? ` · ${formatYearOfStudy(card.yearOfStudy)}` : ""}
          </Text>
        </View>
        {last > 0 ? (
          <View style={[StyleSheet.absoluteFill, styles.tapLayer]} pointerEvents="box-none">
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
        {typeof card.compatibilityScore === "number" ? (
          <View
            style={[styles.match, { backgroundColor: theme.primary }]}
            pointerEvents="none"
            accessibilityLabel={matchBadgeText(card.compatibilityScore)}
          >
            <Text style={styles.matchText}>{matchBadgeText(card.compatibilityScore)}</Text>
          </View>
        ) : null}
        {last > 0 ? (
          <View style={styles.dots} pointerEvents="none">
            {card.photos.map((_uri, i) => (
              <View
                key={i}
                style={[styles.dot, i === page && { backgroundColor: theme.primary }]}
              />
            ))}
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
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
  // No background, border or radius here: the animated card surface in SwipeCard provides them.
  card: { flex: 1 },
  photoWrap: {
    margin: spacing.sm,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: colors.chip,
  },
  scrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: "45%" },
  caption: { position: "absolute", left: spacing.md, right: spacing.md, bottom: spacing.md },
  tapLayer: { zIndex: 1 }, // above the photo, below the badge and dots
  match: {
    zIndex: 2,
    position: "absolute",
    right: spacing.sm,
    top: spacing.sm + 14, // below the page dots
    backgroundColor: "rgba(20,20,26,0.78)",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  matchText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  tapRow: { flex: 1, flexDirection: "row" },
  tapZone: { flex: 1 },
  dots: {
    zIndex: 2,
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
  name: { fontSize: 26, fontWeight: "800", color: "#FFFFFF" },
  meta: { fontSize: 14, color: "rgba(255,255,255,0.9)", marginTop: 2 },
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
