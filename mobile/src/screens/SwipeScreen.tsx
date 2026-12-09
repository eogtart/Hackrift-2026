import { useCallback, useRef, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { DeckCard, SwipeInput, SwipeQuotaStatus } from "@hackrift/shared";
import { isApiError } from "../api/client";
import { demoApi, interviewApi, swipeApi } from "../api/endpoints";
import { partnerFromCard, toMatchId } from "../chat/chatLogic";
import { useChatStore } from "../chat/ChatStore";
import { AiHeaderButton } from "../components/AiHeaderButton";
import { ValuesBanner } from "../components/ValuesBanner";
import { SwipeDeckSkeleton } from "../components/Skeleton";
import { Button, Centered } from "../components/ui";
import { FiltersButton } from "../components/FiltersButton";
import { ModePill } from "../components/ModePill";
import { SwipeFilterModal } from "../components/SwipeFilterModal";
import { useDeckForModeSwitch } from "../mode/modeSwitch";
import { emptyDeckTitle, positiveActionLabel } from "../mode/modeTheme";
import { useTheme } from "../mode/themeContext";
import { useMatch } from "../match/MatchContext";
import { useDemo } from "../demo/DemoContext";
import { fakeSwipeOutcome, isDemoPartner, startDemoChat, withDemoPartner } from "../demo/demoLogic";
import { useProfile } from "../profile/ProfileContext";
import { hasActiveFilters } from "../swipe/filterLogic";
import { useSwipeFilters } from "../swipe/SwipeFiltersContext";
import { cardSwipeAction, removeLikeDialog } from "../swipe/likedCard";
import { SwipeCard, type SwipeCardHandle } from "../swipe/SwipeCard";
import { colors, spacing } from "../theme";

const noop = () => undefined;
const quotaLabel = (q: SwipeQuotaStatus) =>
  q.limit > 1000
    ? "Unlimited swipes (test mode)"
    : `${q.remaining} swipe${q.remaining === 1 ? "" : "s"} left this week`;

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
  const { showMatch } = useMatch();
  const topCard = useRef<SwipeCardHandle>(null);
  const [valuesDone, setValuesDone] = useState(true); // assume done until we know, so the banner never flashes
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const [refreshing, setRefreshing] = useState(false);

  // Filters live above the tabs, so they are still on when you come back to this tab.
  const { filters, active: filtersActive, setFilters, resetFilters } = useSwipeFilters();
  const { profile } = useProfile();
  // Demo Mode (recording the hackathon video): Sarah first in the deck, and a guaranteed match with her. Off for everyone
  // else. A ref keeps load() stable, so this never re-fetches the deck by itself.
  const demo = useDemo();
  const chatStore = useChatStore();
  const refreshChats = chatStore.refresh;
  const demoRef = useRef(demo);
  demoRef.current = demo;
  const [filtersOpen, setFiltersOpen] = useState(false);

  // `reset` asks the server to recycle this mode's past swipes when nothing is left (matches/quota are untouched).
  const load = useCallback(
    async (reset = false) => {
      // The banner is a nicety: a failure here must never block the deck.
      interviewApi
        .status()
        .then((r) => setValuesDone(r.profile.status === "completed"))
        .catch(() => undefined);
      try {
        const res = await swipeApi.deck(reset, filters);
        setDeck(
          withDemoPartner(
            res.deck,
            demoRef.current.partnerPending && !hasActiveFilters(filters), // demo only: never changes a real deck
          ),
        );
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
    },
    [filters],
  );

  const refreshDeck = useCallback(async () => {
    setRefreshing(true);
    try {
      await load(true); // the deck array is replaced wholesale, so the top card is index 0 again
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  // Reload whenever the tab gains focus (e.g. after finishing the profile).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // A mode switch (the pill or Settings) means a different pool: drop the old cards and fetch the new deck right away.
  const { mode } = useTheme();
  const { modeSettledCount } = useProfile();
  const clearDeck = useCallback(() => {
    setDeck([]);
    setNotice(null);
    setView({ kind: "loading" });
  }, []);
  const reload = useCallback(() => void load(), [load]);
  useDeckForModeSwitch(mode, modeSettledCount, reload, clearDeck);

  // Applying or resetting starts the deck over from its first card: the old cards go and the new ones are fetched
  // (load() changes with the filters, so the focus effect above fetches).
  const applyFilters = (next: Parameters<typeof setFilters>[0]) => {
    setFiltersOpen(false);
    clearDeck();
    setFilters(next);
  };
  const clearFilters = () => {
    setFiltersOpen(false);
    clearDeck();
    resetFilters();
  };
  const header = (
    <View style={styles.header}>
      <ModePill />
      <View style={styles.headerRight}>
        <FiltersButton active={filtersActive} onPress={() => setFiltersOpen(true)} />
        <AiHeaderButton />
      </View>
    </View>
  );
  const filterModal = (
    <SwipeFilterModal
      visible={filtersOpen}
      filters={filters}
      ownInterests={profile?.interests ?? []}
      onApply={applyFilters}
      onReset={clearFilters}
      onClose={() => setFiltersOpen(false)}
    />
  );

  const top = deck[0];
  // The demo partner can always be swiped, even with no real swipes left this week.
  const demoTop = demo.active && !!top && isDemoPartner(top);
  const outOfSwipes = quota !== null && quota.remaining <= 0 && !demoTop;
  const next = deck[1];

  // Runs after the card has finished flying off screen (drag or button).
  const act = async (direction: SwipeInput["direction"]) => {
    if (!top || busy) return;
    const action = cardSwipeAction(top, direction);
    if (action === "keep-like") {
      // Keep the pending like: just move on locally. No request, no quota, no feedback needed.
      setNotice(null);
      setDeck((d) => d.slice(1));
      return;
    }
    if (action === "confirm-remove-like") {
      topCard.current?.reset(); // the card springs back and stays visible behind the dialog
      const { title, message } = removeLikeDialog(top.displayName);
      Alert.alert(title, message, [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => void submit(top, "left") },
      ]);
      return;
    }
    if (outOfSwipes) return;
    await submit(top, direction);
  };

  const submit = async (card: DeckCard, direction: SwipeInput["direction"]) => {
    setBusy(true);
    setNotice(null);
    const drop = (d: DeckCard[]) => d.filter((c) => c.userId !== card.userId);
    try {
      if (demoRef.current.active && isDemoPartner(card)) {
        // Demo Mode: Sarah is not in the real deck, so there is no swipe request and no quota. Right = a match: the
        // server creates the REAL chat with her (welcome message included) so the Chat tab lists it. Left = move on.
        setDeck(drop);
        demoRef.current.consumePartner();
        if (fakeSwipeOutcome(direction).isMatch) {
          const matchId = await startDemoChat(demoApi.match, () => void refreshChats());
          void refreshChats(); // the chat list shows it as soon as the modal closes
          showMatch({ matchId: toMatchId(matchId), mode, partner: partnerFromCard(card) });
        }
        return;
      }
      const res = await swipeApi.swipe({ targetUserId: card.userId, direction });
      setQuota(res.quota);
      const rest = drop(deck);
      setDeck(drop);
      if (res.unliked === true) Alert.alert("Like removed");
      // matchId is normalised: anything that is not a valid id falls back to opening the chat list instead of a broken room
      if (res.isMatch)
        showMatch({
          matchId: toMatchId(res.matchId),
          mode: res.swipe.mode ?? mode, // the mode the server recorded for this swipe
          partner: partnerFromCard(card),
        });
      if (rest.length === 0 && res.quota.remaining > 0) void load();
    } catch (e) {
      if (isApiError(e) && e.status === 429) {
        setQuota((q) => (q ? { ...q, used: q.limit, remaining: 0 } : q)); // server is the source of truth
      } else if (isApiError(e) && e.code === "PROFILE_INCOMPLETE") {
        setView({ kind: "incomplete" });
      } else if (isApiError(e) && e.code === "ALREADY_MATCHED") {
        setDeck(drop); // active match: unmatching happens in chat
        Alert.alert("You are already matched with this user.");
      } else if (isApiError(e) && (e.status === 404 || e.status === 409)) {
        setDeck(drop);
        setNotice("That profile is no longer available.");
      } else {
        setNotice(isApiError(e) ? e.message : "Could not reach the server.");
        topCard.current?.reset(); // the swipe did not happen: bring the card back
      }
    } finally {
      setBusy(false);
    }
  };

  if (view.kind === "loading") {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        {header}
        <Text style={styles.quota}> </Text>
        <SwipeDeckSkeleton />
        {filterModal}
      </SafeAreaView>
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
      {header}
      <Text style={styles.quota} accessibilityLiveRegion="polite">
        {quota ? quotaLabel(quota) : ""}
      </Text>
      {!valuesDone && !bannerDismissed ? (
        <ValuesBanner
          onStart={() => navigation.navigate("ValuesInterview")}
          onDismiss={() => setBannerDismissed(true)}
        />
      ) : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {outOfSwipes ? (
        <Centered>
          <Text style={styles.heading}>Out of swipes</Text>
          <Text style={styles.body}>
            You&apos;ve used all {quota?.limit} swipes this week. They reset every Monday at 12:00
            am (SGT).
          </Text>
        </Centered>
      ) : top ? (
        <View style={{ flex: 1 }}>
          <View style={styles.deck}>
            {/* Next card first so the top card is drawn over it; keys keep each card's state when it is promoted. */}
            {next ? (
              <SwipeCard
                key={next.userId}
                card={next}
                active={false}
                enabled={false}
                onSwiped={noop}
              />
            ) : null}
            <SwipeCard
              key={top.userId}
              ref={topCard}
              card={top}
              active
              enabled={!busy}
              onSwiped={(direction) => void act(direction)}
            />
          </View>
          <View style={styles.actions}>
            <Button
              title="Pass"
              variant="outline"
              disabled={busy}
              onPress={() => topCard.current?.swipe("left")}
              style={styles.actionBtn}
            />
            <Button
              title={positiveActionLabel(mode)}
              disabled={busy}
              onPress={() => topCard.current?.swipe("right")}
              style={styles.actionBtn}
            />
          </View>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.emptyScroll}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void refreshDeck()} />
          }
        >
          {filtersActive ? (
            <Centered>
              <Text style={styles.heading} testID="no-filter-matches">
                No profiles match your filters
              </Text>
              <Text style={styles.body}>Try fewer filters to see more people.</Text>
              <Button title="Clear Filters" onPress={clearFilters} />
            </Centered>
          ) : (
            <Centered>
              <Text style={styles.heading}>{emptyDeckTitle(mode)}</Text>
              <Text style={styles.body}>
                Pull down or tap Refresh to see people you passed on in this mode.
              </Text>
              <Text style={styles.body}>Your matches and chats are kept.</Text>
              <Button
                title={refreshing ? "Refreshing..." : "See Passed Profiles"}
                loading={refreshing}
                onPress={() => void refreshDeck()}
              />
            </Centered>
          )}
        </ScrollView>
      )}
      {filterModal}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: spacing.md,
  },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  deck: { flex: 1 },
  emptyScroll: { flexGrow: 1 },
  safe: { flex: 1, backgroundColor: colors.bg },
  quota: {
    textAlign: "center",
    fontWeight: "700",
    color: colors.text,
    paddingVertical: spacing.sm,
  },
  notice: { textAlign: "center", color: colors.danger, paddingBottom: spacing.sm },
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
