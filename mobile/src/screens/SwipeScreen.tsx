import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { DeckCard, SwipeInput, SwipeQuotaStatus } from "@hackrift/shared";
import { isApiError } from "../api/client";
import { swipeApi } from "../api/endpoints";
import { AiFab } from "../components/AiFab";
import { DeckCardView } from "../components/DeckCardView";
import { MatchModal } from "../components/MatchModal";
import { Button, Centered } from "../components/ui";
import { colors, spacing } from "../theme";

type View_ =
  | { kind: "loading" }
  | { kind: "incomplete" }
  | { kind: "error"; message: string }
  | { kind: "ready" };

export function SwipeScreen() {
  const navigation = useNavigation<{ navigate: (screen: string) => void }>();
  const [view, setView] = useState<View_>({ kind: "loading" });
  const [deck, setDeck] = useState<DeckCard[]>([]);
  const [quota, setQuota] = useState<SwipeQuotaStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [match, setMatch] = useState<DeckCard | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await swipeApi.deck();
      setDeck(res.deck);
      setQuota(res.quota);
      setView({ kind: "ready" });
    } catch (e) {
      if (isApiError(e) && e.code === "PROFILE_INCOMPLETE") setView({ kind: "incomplete" });
      else
        setView({
          kind: "error",
          message: isApiError(e) ? e.message : "Could not reach the server.",
        });
    }
  }, []);

  // Reload whenever the tab gains focus (e.g. after finishing the profile).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const outOfSwipes = quota !== null && quota.remaining <= 0;
  const top = deck[0];

  const act = async (direction: SwipeInput["direction"]) => {
    if (!top || busy || outOfSwipes) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await swipeApi.swipe({ targetUserId: top.userId, direction });
      setQuota(res.quota);
      const rest = deck.slice(1);
      setDeck(rest);
      if (res.isMatch) setMatch(top);
      if (rest.length === 0 && res.quota.remaining > 0) void load();
    } catch (e) {
      if (isApiError(e) && e.status === 429) {
        setQuota((q) => (q ? { ...q, used: q.limit, remaining: 0 } : q)); // server is the source of truth
      } else if (isApiError(e) && e.code === "PROFILE_INCOMPLETE") {
        setView({ kind: "incomplete" });
      } else if (isApiError(e) && (e.status === 404 || e.status === 409)) {
        setDeck((d) => d.slice(1));
        setNotice("That profile is no longer available.");
      } else {
        setNotice(isApiError(e) ? e.message : "Could not reach the server.");
      }
    } finally {
      setBusy(false);
    }
  };

  if (view.kind === "loading") {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  if (view.kind === "incomplete") {
    return (
      <Centered>
        <Text style={styles.heading}>Finish your profile first</Text>
        <Text style={styles.body}>
          Add your name, birth date, gender, university and at least one photo to start swiping.
        </Text>
        <Button title="Go to profile" onPress={() => navigation.navigate("Profile")} />
      </Centered>
    );
  }
  if (view.kind === "error") {
    return (
      <Centered>
        <Text style={styles.body}>{view.message}</Text>
        <Button title="Try again" onPress={() => void load()} />
      </Centered>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <Text style={styles.quota} accessibilityLiveRegion="polite">
        {quota ? `${quota.remaining} swipe${quota.remaining === 1 ? "" : "s"} left this week` : ""}
      </Text>
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {top ? (
        <View style={{ flex: 1 }}>
          <DeckCardView key={top.userId} card={top} />
          {outOfSwipes ? (
            <Text style={styles.out}>
              You&apos;re out of swipes. They reset every Monday at 12:00 am (SGT).
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button
              title="Pass"
              variant="outline"
              disabled={busy || outOfSwipes}
              onPress={() => void act("left")}
              style={styles.actionBtn}
            />
            <Button
              title="Like"
              disabled={busy || outOfSwipes}
              onPress={() => void act("right")}
              style={styles.actionBtn}
            />
          </View>
        </View>
      ) : outOfSwipes ? (
        <Centered>
          <Text style={styles.heading}>Out of swipes</Text>
          <Text style={styles.body}>
            You&apos;ve used all {quota?.limit} swipes this week. They reset every Monday at 12:00
            am (SGT).
          </Text>
        </Centered>
      ) : (
        <Centered>
          <Text style={styles.heading}>No more profiles right now</Text>
          <Text style={styles.body}>Check back later as more people join.</Text>
          <Button title="Refresh" onPress={() => void load()} />
        </Centered>
      )}

      <MatchModal card={match} onClose={() => setMatch(null)} />
      <AiFab />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  quota: {
    textAlign: "center",
    fontWeight: "700",
    color: colors.text,
    paddingVertical: spacing.sm,
  },
  notice: { textAlign: "center", color: colors.danger, paddingBottom: spacing.sm },
  out: { textAlign: "center", color: colors.danger, fontWeight: "600", padding: spacing.sm },
  actions: { flexDirection: "row", gap: spacing.md, padding: spacing.md },
  actionBtn: { flex: 1 },
  heading: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.text,
    marginBottom: spacing.sm,
    textAlign: "center",
  },
  body: { fontSize: 15, color: colors.muted, textAlign: "center", marginBottom: spacing.md },
});
