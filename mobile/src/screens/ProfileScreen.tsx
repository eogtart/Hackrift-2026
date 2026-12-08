import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Button, Centered } from "../components/ui";
import { DeckCardView } from "../components/DeckCardView";
import { useProfile } from "../profile/ProfileContext";
import { profileToCard } from "../profile/profileEditLogic";
import { colors, spacing } from "../theme";
import { ProfileSetupScreen } from "./ProfileSetupScreen";

/** Read-only preview of your own swipe card, with shortcuts to edit it and to retake the values interview. */
export function ProfileScreen() {
  const navigation = useNavigation<{ navigate: (screen: string) => void }>();
  const { profile, status, error, refresh } = useProfile();

  if (status === "loading" && !profile) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  if (status === "error" && !profile) {
    return (
      <Centered>
        <Text style={styles.error}>{error}</Text>
        <Button title="Retry" onPress={() => void refresh()} />
      </Centered>
    );
  }
  if (!profile) return <ProfileSetupScreen />; // no profile yet: create it

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <Text style={styles.hint}>This is how others see you</Text>
      {!profile.profileComplete ? (
        <Text style={styles.warn}>Add a photo to unlock swiping.</Text>
      ) : null}
      <View style={styles.card}>
        <DeckCardView card={profileToCard(profile)} />
      </View>
      <View style={styles.actions}>
        <Button title="Edit Profile" onPress={() => navigation.navigate("ProfileEdit")} />
        <Button
          title="Retake Values Interview"
          variant="outline"
          onPress={() => navigation.navigate("ValuesInterview")}
          style={{ marginTop: spacing.sm }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  hint: {
    textAlign: "center",
    color: colors.muted,
    fontWeight: "600",
    paddingVertical: spacing.sm,
  },
  warn: { color: colors.danger, textAlign: "center", fontWeight: "600", marginBottom: spacing.sm },
  error: { color: colors.danger, marginBottom: spacing.md, textAlign: "center" },
  card: {
    flex: 1,
    marginHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#fff",
  },
  actions: { padding: spacing.md },
});
