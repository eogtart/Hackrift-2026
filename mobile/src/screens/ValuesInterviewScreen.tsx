import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import {
  INTERVIEW_ANSWER_MAX,
  type InterviewQuestion,
  type InterviewQuotaStatus,
  type ValuesProfileDTO,
} from "@hackrift/shared";
import { interviewApi } from "../api/endpoints";
import { Button, Centered } from "../components/ui";
import {
  barPercent,
  buildSubmission,
  clampStep,
  describeInterviewError,
  guidance,
  progressFraction,
  progressLabel,
  topTraits,
  type Answers,
} from "../interview/interviewLogic";
import { useTheme } from "../mode/themeContext";
import { colors, spacing } from "../theme";

type Phase =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "wizard" }
  | { kind: "analyzing" }
  | { kind: "result"; profile: ValuesProfileDTO };

export function ValuesInterviewScreen() {
  const { primary } = useTheme();
  const navigation = useNavigation<{ goBack: () => void }>();
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [quota, setQuota] = useState<InterviewQuotaStatus | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [limitReached, setLimitReached] = useState(false);

  const load = useCallback(async () => {
    setPhase({ kind: "loading" });
    try {
      const [q, status] = await Promise.all([interviewApi.questions(), interviewApi.status()]);
      setQuestions(q.questions);
      setQuota(status.quota);
      setLimitReached(status.quota.remaining <= 0);
      setPhase({ kind: "wizard" });
    } catch {
      setPhase({ kind: "error", message: "Couldn't load the interview. Check your connection." });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    const body = buildSubmission(questions, answers);
    if (!body) return;
    setNotice(null);
    setPhase({ kind: "analyzing" });
    try {
      const res = await interviewApi.submit(body);
      setQuota((q) => (q ? { ...q, remaining: res.remainingToday } : q));
      setPhase({ kind: "result", profile: res.profile });
    } catch (e) {
      const d = describeInterviewError(e);
      setNotice(d.message);
      if (d.limitReached) setLimitReached(true);
      setPhase({ kind: "wizard" }); // answers are kept so the user can simply try again
    }
  };

  if (phase.kind === "loading") {
    return (
      <Centered>
        <ActivityIndicator color={primary} />
      </Centered>
    );
  }
  if (phase.kind === "error") {
    return (
      <Centered>
        <Text style={styles.body}>{phase.message}</Text>
        <Button title="Try again" onPress={() => void load()} />
      </Centered>
    );
  }
  if (phase.kind === "analyzing") {
    return (
      <Centered>
        <ActivityIndicator size="large" color={primary} />
        <Text style={styles.analyzing} accessibilityLiveRegion="polite">
          Analyzing your values...
        </Text>
        <Text style={styles.body}>This can take up to a minute. Please keep the app open.</Text>
      </Centered>
    );
  }
  if (phase.kind === "result") {
    const { profile } = phase;
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Your values</Text>
        {profile.interviewSummary ? (
          <View style={styles.summary}>
            <Text style={styles.summaryText}>{profile.interviewSummary}</Text>
          </View>
        ) : null}
        <Text style={styles.sectionTitle}>Your top traits</Text>
        {profile.traits
          ? topTraits(profile.traits).map((t) => (
              <View key={t.key} style={styles.traitRow}>
                <View style={styles.traitHead}>
                  <Text style={styles.traitLabel}>{t.label}</Text>
                  <Text style={[styles.traitScore, { color: primary }]}>{t.score}</Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: `${barPercent(t.score)}%`, backgroundColor: primary },
                    ]}
                  />
                </View>
              </View>
            ))
          : null}
        <Text style={styles.body}>
          Your swipe deck is now ranked by how well your values match.
          {quota && quota.remaining > 0
            ? ` You can retake this ${quota.remaining} more time${quota.remaining === 1 ? "" : "s"} today.`
            : ""}
        </Text>
        <Button title="Back to Swiping" onPress={() => navigation.goBack()} />
      </ScrollView>
    );
  }

  // wizard
  const total = questions.length;
  const i = clampStep(step, total);
  const q = questions[i]!;
  const text = answers[q.id] ?? "";
  const g = guidance(text);
  const last = i === total - 1;
  const canSubmit = buildSubmission(questions, answers) !== null && !limitReached;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.progressRow}>
          <View
            style={styles.barTrack}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 1, max: total, now: i + 1 }}
          >
            <View
              style={[
                styles.barFill,
                { width: `${progressFraction(i, total) * 100}%`, backgroundColor: primary },
              ]}
            />
          </View>
          <Text style={styles.progressText}>{progressLabel(i, total)}</Text>
        </View>

        <Text style={styles.scenario}>{q.text}</Text>
        <TextInput
          value={text}
          onChangeText={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
          multiline
          maxLength={INTERVIEW_ANSWER_MAX + 50}
          placeholder="Write your answer here..."
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <Text style={[styles.guidance, !g.ok && g.count > 0 && { color: colors.danger }]}>
          {g.count === 0 ? q.hint : g.message}
        </Text>

        {limitReached ? (
          <Text style={styles.error}>
            You've used both of today's attempts. They reset at 12:00 am (SGT).
          </Text>
        ) : null}
        {notice && !limitReached ? <Text style={styles.error}>{notice}</Text> : null}

        <View style={styles.nav}>
          <Button
            title="Back"
            variant="outline"
            disabled={i === 0}
            onPress={() => setStep(i - 1)}
            style={styles.navBtn}
          />
          {last ? (
            <Button
              title="Submit"
              disabled={!canSubmit}
              onPress={() => void submit()}
              style={styles.navBtn}
            />
          ) : (
            <Button
              title="Next"
              disabled={!g.ok}
              onPress={() => setStep(i + 1)}
              style={styles.navBtn}
            />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md, backgroundColor: colors.bg },
  title: { fontSize: 26, fontWeight: "800", color: colors.text },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  body: { color: colors.muted, fontSize: 14, textAlign: "center", marginVertical: spacing.sm },
  analyzing: { fontSize: 20, fontWeight: "800", color: colors.text, marginTop: spacing.md },
  progressRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  progressText: { fontWeight: "700", color: colors.text, minWidth: 34, textAlign: "right" },
  barTrack: {
    flex: 1,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.chip,
    overflow: "hidden",
  },
  barFill: { height: "100%", borderRadius: 5 },
  scenario: { fontSize: 17, lineHeight: 24, color: colors.text, fontWeight: "600" },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: spacing.md,
    minHeight: 150,
    textAlignVertical: "top",
    color: colors.text,
    fontSize: 15,
  },
  guidance: { color: colors.muted, fontSize: 13 },
  error: { color: colors.danger, fontWeight: "600" },
  nav: { flexDirection: "row", gap: spacing.md },
  navBtn: { flex: 1 },
  summary: { backgroundColor: colors.chip, borderRadius: 14, padding: spacing.md },
  summaryText: { fontSize: 16, lineHeight: 23, color: colors.text },
  traitRow: { gap: 6 },
  traitHead: { flexDirection: "row", justifyContent: "space-between" },
  traitLabel: { fontWeight: "700", color: colors.text },
  traitScore: { fontWeight: "700" },
});
