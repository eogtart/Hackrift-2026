import { useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import type { DeckCard } from "@hackrift/shared";
import { colors, spacing } from "../theme";

export function DeckCardView({ card }: { card: DeckCard }) {
  const { width } = useWindowDimensions();
  const cardWidth = width - spacing.md * 2;
  const [page, setPage] = useState(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.round(e.nativeEvent.contentOffset.x / cardWidth));

  return (
    <ScrollView style={[styles.card, { width: cardWidth }]} showsVerticalScrollIndicator={false}>
      <View>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScroll}
        >
          {card.photos.map((uri) => (
            <Image
              key={uri}
              source={{ uri }}
              style={{ width: cardWidth, height: cardWidth * 1.15 }}
              resizeMode="cover"
            />
          ))}
        </ScrollView>
        {card.photos.length > 1 ? (
          <View style={styles.dots}>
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
