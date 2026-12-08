import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import {
  GENDERS,
  INTEREST_OPTIONS,
  formatYearOfStudy,
  type Gender,
  type ProfileDto,
} from "@hackrift/shared";
import { isApiError } from "../api/client";
import { profileApi } from "../api/endpoints";
import { InterestTagsEditor } from "../components/InterestTagsEditor";
import { PhotoListEditor } from "../components/PhotoListEditor";
import { Button, Centered, ChipGroup, Field, labelize } from "../components/ui";
import { useProfile } from "../profile/ProfileContext";
import {
  BIO_MAX,
  bioCounter,
  buildPatch,
  draftFromProfile,
  limitInterestedIn,
  hasChanges,
  limitInterests,
  validatePatch,
  type EditDraft,
} from "../profile/profileEditLogic";
import { displayBirthdate } from "../profile/birthdate";
import { colors, spacing } from "../theme";

function LockedField({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.locked} accessibilityLabel={`${label}: ${value}. Locked.`}>
      <Text style={styles.lockedLabel}>🔒 {label}</Text>
      <Text style={styles.lockedValue}>{value}</Text>
    </View>
  );
}

export function ProfileEditScreen() {
  const { profile, status } = useProfile();
  if (!profile) {
    return (
      <Centered>
        {status === "loading" ? (
          <ActivityIndicator />
        ) : (
          <Text style={styles.note}>Create your profile first (Profile tab).</Text>
        )}
      </Centered>
    );
  }
  // Keyed on the user so a different account never inherits a draft.
  return <Editor key={profile.userId} profile={profile} />;
}

function Editor({ profile }: { profile: ProfileDto }) {
  const navigation = useNavigation<{ goBack: () => void }>();
  const { setProfile } = useProfile();
  const [draft, setDraft] = useState<EditDraft>(() => draftFromProfile(profile));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  const fail = (field: string, text: string) => setErrors((e) => ({ ...e, [field]: text }));
  const clear = (field: string) =>
    setErrors((e) => {
      const { [field]: _gone, ...rest } = e;
      return rest;
    });

  const setInterests = (next: string[]) => {
    const res = limitInterests(next);
    if (!res.ok) return fail("interests", res.error);
    clear("interests");
    setDraft((d) => ({ ...d, interests: res.value }));
  };
  const setInterestedIn = (next: Gender[]) => {
    const res = limitInterestedIn(next);
    if (!res.ok) return fail("interestedIn", res.error);
    clear("interestedIn");
    setDraft((d) => ({ ...d, interestedIn: res.value }));
  };

  const save = async () => {
    setMessage(null);
    const patch = buildPatch(profile, draft);
    if (!hasChanges(patch)) return setMessage({ text: "No changes to save.", ok: false });
    const invalid = validatePatch(patch);
    if (Object.keys(invalid).length) {
      setErrors(invalid);
      return setMessage({ text: "Fix the highlighted fields.", ok: false });
    }
    setErrors({});
    setSaving(true);
    try {
      const saved = await profileApi.update(patch);
      setProfile(saved); // Profile preview and Settings update immediately
      navigation.goBack();
    } catch (e) {
      setMessage({
        text: isApiError(e) ? e.message : "Could not reach the server. Your edits are still here.",
        ok: false,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={styles.section}>Your photos</Text>
          <PhotoListEditor
            photos={draft.photos}
            onChange={(photos) => {
              clear("photos");
              setDraft((d) => ({ ...d, photos }));
            }}
            error={errors.photos}
          />

          <Text style={[styles.section, { marginTop: spacing.lg }]}>About you</Text>
          <Field
            label="Display name"
            value={draft.displayName}
            onChangeText={(displayName) => setDraft((d) => ({ ...d, displayName }))}
            error={errors.displayName}
            maxLength={50}
          />
          <ChipGroup
            label="Interested in"
            options={GENDERS}
            selected={draft.interestedIn}
            onChange={setInterestedIn}
            multi
            format={labelize}
            error={errors.interestedIn}
          />
          <Field
            label={`Bio  ${bioCounter(draft.bio)}`}
            value={draft.bio}
            onChangeText={(bio) => setDraft((d) => ({ ...d, bio }))}
            error={errors.bio}
            multiline
            maxLength={BIO_MAX}
            style={{ minHeight: 100, textAlignVertical: "top" }}
          />
          <InterestTagsEditor
            presets={INTEREST_OPTIONS}
            selected={draft.interests}
            onChange={setInterests}
            error={errors.interests}
          />

          <Text style={[styles.section, { marginTop: spacing.lg }]}>Locked</Text>
          <Text style={styles.note}>Contact support to change these.</Text>
          <LockedField
            label="Age"
            value={`${profile.age} (born ${displayBirthdate(profile.birthDate)})`}
          />
          <LockedField label="Gender" value={labelize(profile.gender)} />
          <LockedField label="University" value={profile.university} />
          {profile.yearOfStudy ? (
            <LockedField label="Year of study" value={formatYearOfStudy(profile.yearOfStudy)} />
          ) : null}

          {message ? (
            <Text style={[styles.message, { color: message.ok ? "#1f8a4c" : colors.danger }]}>
              {message.text}
            </Text>
          ) : null}
          <Button title="Save changes" onPress={save} loading={saving} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.md, paddingBottom: spacing.lg * 2 },
  section: { fontSize: 18, fontWeight: "800", color: colors.text, marginBottom: spacing.sm },
  note: { color: colors.muted, marginBottom: spacing.sm },
  error: { color: colors.danger, fontSize: 13, marginBottom: spacing.sm },
  message: { marginVertical: spacing.md, fontWeight: "600" },
  locked: {
    backgroundColor: colors.chip,
    borderRadius: 10,
    padding: spacing.sm + 2,
    marginBottom: spacing.sm,
  },
  lockedLabel: { fontSize: 12, fontWeight: "600", color: colors.muted },
  lockedValue: { fontSize: 16, color: colors.text, marginTop: 2 },
});
