import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { RECOMMEND_PROMPT_MAX, type PlaceCard } from "@hackrift/shared";
import { recommendApi } from "../api/endpoints";
import {
  describeRecommendError,
  promptProblem,
  quotaLabel,
  RESET_NOTE,
  STARTER_PROMPTS,
} from "../ai/dateIdeas";
import { AiBadge } from "../components/AiBadge";
import { PlaceCardView } from "../components/PlaceCardView";
import { colors, spacing } from "../theme";

export function DateIdeasScreen() {
  const [prompt, setPrompt] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const [outOfQuota, setOutOfQuota] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [places, setPlaces] = useState<PlaceCard[] | null>(null);
  const [askedAbout, setAskedAbout] = useState("");

  // Today's remaining requests, before the first question. Runs once.
  useEffect(() => {
    let cancelled = false;
    recommendApi
      .quota()
      .then((q) => {
        if (cancelled) return;
        setRemaining(q.remaining);
        setOutOfQuota(q.remaining === 0);
      })
      .catch(() => undefined); // the badge just stays hidden; asking still works
    return () => {
      cancelled = true;
    };
  }, []);

  const ask = useCallback(async (text: string) => {
    const problem = promptProblem(text);
    if (problem) return setError(problem);
    setLoading(true);
    setError(null);
    try {
      const res = await recommendApi.ask(text.trim());
      setPlaces(res.places);
      setAskedAbout(text.trim());
      setRemaining(res.remainingToday);
      setOutOfQuota(res.remainingToday === 0);
    } catch (e) {
      const d = describeRecommendError(e);
      setError(d.message);
      if (d.outOfQuota) {
        setOutOfQuota(true);
        setRemaining(0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const pickStarter = useCallback(
    (text: string) => {
      setPrompt(text);
      void ask(text);
    },
    [ask],
  );

  const locked = loading || outOfQuota;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <AiBadge />
          <Text style={styles.title}>Date ideas in Singapore</Text>
          {remaining !== null ? (
            <View style={[styles.quota, remaining === 0 && styles.quotaEmpty]}>
              <Text style={[styles.quotaText, remaining === 0 && { color: colors.danger }]}>
                {quotaLabel(remaining)}
              </Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.sub}>
          Tell us the vibe, budget or area and we&apos;ll suggest places. AI can get details wrong,
          so check opening hours before you go.
        </Text>

        <View style={styles.chips}>
          {STARTER_PROMPTS.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              disabled={locked}
              onPress={() => pickStarter(s)}
              style={[styles.chip, locked && { opacity: 0.5 }]}
            >
              <Text style={styles.chipText}>{s}</Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={prompt}
          onChangeText={setPrompt}
          editable={!locked}
          multiline
          maxLength={RECOMMEND_PROMPT_MAX}
          placeholder="e.g. Cosy dessert place near SMU, around $10 each"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <Text style={styles.counter}>
          {prompt.length}/{RECOMMEND_PROMPT_MAX}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: locked }}
          disabled={locked}
          onPress={() => void ask(prompt)}
          style={[styles.ask, locked && { opacity: 0.5 }]}
        >
          <Text style={styles.askText}>{loading ? "AI is thinking…" : "Get ideas"}</Text>
        </Pressable>

        {outOfQuota ? (
          <Text style={styles.notice}>
            You&apos;ve used all of today&apos;s requests. {RESET_NOTE}
          </Text>
        ) : null}
        {error && !outOfQuota ? <Text style={styles.error}>{error}</Text> : null}

        {loading ? (
          <View style={styles.loading} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.ai} />
            <Text style={styles.loadingText}>AI is thinking… (This may take up to 30 seconds)</Text>
          </View>
        ) : null}

        {places && !loading ? (
          <View style={styles.results}>
            <Text style={styles.resultsTitle}>For &ldquo;{askedAbout}&rdquo;</Text>
            {places.map((p) => (
              <PlaceCardView key={`${p.name}-${p.neighborhood}`} place={p} />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" },
  title: { fontSize: 20, fontWeight: "800", color: colors.text },
  quota: {
    marginLeft: "auto",
    backgroundColor: colors.aiSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  quotaEmpty: { backgroundColor: "#fdeceb" },
  quotaText: { color: colors.ai, fontWeight: "700", fontSize: 12 },
  sub: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    backgroundColor: colors.aiSoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: { color: colors.ai, fontWeight: "600", fontSize: 13 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: spacing.md,
    minHeight: 88,
    textAlignVertical: "top",
    color: colors.text,
    fontSize: 15,
  },
  counter: { alignSelf: "flex-end", color: colors.muted, fontSize: 12, marginTop: -spacing.sm },
  ask: {
    backgroundColor: colors.ai,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  askText: { color: colors.primaryText, fontWeight: "800", fontSize: 16 },
  notice: { color: colors.danger, fontWeight: "600" },
  error: { color: colors.danger },
  loading: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  loadingText: { color: colors.muted },
  results: { gap: spacing.md },
  resultsTitle: { fontWeight: "700", color: colors.text, fontSize: 15 },
});
