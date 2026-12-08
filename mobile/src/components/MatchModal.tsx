import { useEffect } from "react";
import { BackHandler, Image, StyleSheet, Text, View } from "react-native";
import type { MatchPartner, Mode } from "@hackrift/shared";
import { matchedInText, themeFor } from "../mode/modeTheme";
import { colors, spacing } from "../theme";
import { Button } from "./ui";

/**
 * "It's a match!" as a plain full-screen overlay, NOT react-native's <Modal>. Rendered at the app root, the native
 * Modal on Android (new architecture) mounted its content in the main window at a squeezed size, leaving a 160px photo
 * and two stacked buttons floating over the swipe card. An overlay is ordinary layout: it fills its parent and sits
 * above the navigator through zIndex/elevation. The parent must be a full-size View (see MatchProvider).
 */
export function MatchModal({
  partner,
  mode,
  onClose,
  onSendMessage,
}: {
  partner: MatchPartner | null;
  /** The mode the match was made in. Its colour is used, not the user's current mode. */
  mode: Mode | null;
  onClose: () => void;
  /** Closes the modal and opens the conversation. */
  onSendMessage: () => void;
}) {
  // The Android back button dismisses the overlay instead of leaving the screen behind it.
  useEffect(() => {
    if (!partner) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [partner, onClose]);

  if (!partner || !mode) return null;
  const theme = themeFor(mode);
  return (
    <View style={styles.backdrop} accessibilityViewIsModal>
      <View style={styles.sheet}>
        <Text style={[styles.title, { color: theme.primary }]}>It&apos;s a match!</Text>
        {partner.photo ? <Image source={{ uri: partner.photo }} style={styles.photo} /> : null}
        <Text style={styles.text}>You and {partner.displayName} liked each other.</Text>
        <View style={[styles.badge, { backgroundColor: theme.tint, borderColor: theme.primary }]}>
          <Text style={[styles.badgeText, { color: theme.primary }]}>{matchedInText(mode)}</Text>
        </View>
        <Button
          title="Send message"
          color={theme.primary}
          onPress={onSendMessage}
          style={{ alignSelf: "stretch" }}
        />
        <Button
          title="Keep swiping"
          variant="outline"
          onPress={onClose}
          style={{ alignSelf: "stretch", marginTop: spacing.sm }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000, // above the navigator
    elevation: 1000,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  sheet: {
    backgroundColor: colors.bg,
    borderRadius: 20,
    padding: spacing.lg,
    alignItems: "center",
    alignSelf: "stretch",
  },
  title: { fontSize: 28, fontWeight: "800", marginBottom: spacing.md },
  photo: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.chip,
    marginBottom: spacing.md,
  },
  text: { fontSize: 16, color: colors.text, marginBottom: spacing.sm, textAlign: "center" },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: spacing.lg,
  },
  badgeText: { fontSize: 14, fontWeight: "800" },
});
