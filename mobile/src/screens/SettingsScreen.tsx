import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { isApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../components/ui";
import type { LegalKind } from "../legal/legalContent";
import { switchMode } from "../mode/modeSwitch";
import { MODE_DESCRIPTION, switchTitle } from "../mode/modeTheme";
import { useTheme } from "../mode/themeContext";
import { profileApi } from "../api/endpoints";
import { useProfile } from "../profile/ProfileContext";
import { colors, spacing } from "../theme";

export function SettingsScreen() {
  const navigation = useNavigation<{ navigate: (screen: string, params?: object) => void }>();
  const { user, logout, deleteAccount } = useAuth();
  const { profile, setProfile } = useProfile();
  const theme = useTheme();
  const [busy, setBusy] = useState<"logout" | "delete" | "mode" | null>(null);

  const openLegal = (kind: LegalKind) => navigation.navigate("Legal", { kind });

  const confirmLogout = async () => {
    setBusy("logout");
    try {
      await logout(); // best effort throughout, never throws for an offline device
    } finally {
      setBusy(null); // the screen unmounts on success; this only matters if something unexpected failed
    }
  };

  const changeMode = async () => {
    setBusy("mode");
    // Updates the profile context (so the theme changes at once); the Swipe screen then fetches the new deck.
    const res = await switchMode(theme.mode, { update: profileApi.update, publish: setProfile });
    setBusy(null);
    if (!res.ok) {
      Alert.alert(
        "Could not switch mode",
        (isApiError(res.error) ? res.error.message : "Check your connection and try again.") +
          " You are still in " +
          theme.label +
          ".",
      );
    }
  };

  const confirmDelete = () =>
    Alert.alert(
      "Delete your account?",
      "This permanently deletes your profile, swipes and values, and ends your matches. Your messages are removed from other people's chats. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete account",
          style: "destructive",
          onPress: async () => {
            setBusy("delete");
            try {
              await deleteAccount();
            } catch (e) {
              setBusy(null);
              Alert.alert(
                "Could not delete your account",
                (isApiError(e) ? e.message : "Check your connection and try again.") +
                  " Your account has not been deleted.",
              );
            }
          },
        },
      ],
    );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Settings</Text>

        <View
          style={[styles.modeCard, { backgroundColor: theme.tint, borderColor: theme.primary }]}
          accessibilityLabel="Mode"
        >
          <Text style={[styles.modeNow, { color: theme.primary }]}>{theme.pillText}</Text>
          <Text style={styles.modeDesc}>{MODE_DESCRIPTION[theme.mode]}</Text>
          <Button
            title={switchTitle(theme.mode)}
            onPress={() => void changeMode()}
            loading={busy === "mode"}
            disabled={busy !== null || !profile}
            style={{ marginTop: spacing.md }}
          />
        </View>

        <View style={[styles.card, { marginTop: spacing.md }]} accessibilityLabel="Account">
          <Text style={styles.label}>Email</Text>
          <Text style={styles.value}>{user?.email ?? "-"}</Text>
          <Text style={[styles.label, { marginTop: spacing.md }]}>University</Text>
          <Text style={styles.value}>{profile?.university ?? "Not set yet"}</Text>
          <Text style={styles.help}>Your email and university cannot be changed here.</Text>
        </View>

        <Button
          title="Edit Profile"
          onPress={() => navigation.navigate("ProfileEdit")}
          disabled={!profile}
          style={{ marginTop: spacing.md }}
        />

        <View style={[styles.card, { marginTop: spacing.md, paddingVertical: 0 }]}>
          <Row label="Privacy Policy" onPress={() => openLegal("privacy")} />
          <View style={styles.divider} />
          <Row label="Terms of Service" onPress={() => openLegal("terms")} />
        </View>

        <Button
          title="Log Out"
          variant="outline"
          onPress={() => void confirmLogout()}
          loading={busy === "logout"}
          disabled={busy !== null}
          style={{ marginTop: spacing.lg }}
        />
        <Button
          title="Delete Account"
          onPress={confirmDelete}
          loading={busy === "delete"}
          disabled={busy !== null}
          style={styles.danger}
        />
        <Text style={styles.help}>Deleting your account is permanent.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.row}>
      <Text style={styles.rowText}>{label}</Text>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.md, paddingBottom: spacing.lg * 2 },
  title: { fontSize: 26, fontWeight: "800", color: colors.text, marginBottom: spacing.md },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: spacing.md,
    backgroundColor: "#fff",
  },
  modeCard: { borderWidth: 2, borderRadius: 16, padding: spacing.md },
  modeNow: { fontSize: 18, fontWeight: "800" },
  modeDesc: { fontSize: 14, color: colors.text, marginTop: spacing.xs, lineHeight: 20 },
  label: { fontSize: 12, fontWeight: "600", color: colors.muted },
  value: { fontSize: 16, color: colors.text, marginTop: 2 },
  help: { fontSize: 12, color: colors.muted, marginTop: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.md },
  rowText: { flex: 1, fontSize: 16, color: colors.text },
  chevron: { fontSize: 22, color: colors.muted },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  danger: { marginTop: spacing.sm, backgroundColor: colors.danger },
});
