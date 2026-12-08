import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import {
  GENDERS,
  MODES,
  INTEREST_OPTIONS,
  UNIVERSITIES,
  profileSchema,
  type Gender,
  type ProfileDto,
  type Mode,
  type University,
  YEAR_OF_STUDY_OPTIONS,
  formatYearOfStudy,
} from "@hackrift/shared";
import { isApiError } from "../api/client";
import { profileApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { InterestTagsEditor } from "../components/InterestTagsEditor";
import { BirthdatePickerField } from "../components/BirthdatePickerField";
import { PhotoListEditor } from "../components/PhotoListEditor";
import { Button, Centered, ChipGroup, Field, labelize } from "../components/ui";
import { MODE_CHOICE_LABEL, MODE_DESCRIPTION } from "../mode/modeTheme";
import { useThemePreview } from "../mode/themeContext";
import { useProfile } from "../profile/ProfileContext";
import { validateBirthdate } from "../profile/birthdate";
import { colors, spacing } from "../theme";

const YEAR_CHOICES = YEAR_OF_STUDY_OPTIONS.map(String);

interface Form {
  displayName: string;
  birthDate: string;
  gender: Gender[];
  interestedIn: Gender[];
  university: University[];
  mode: Mode[];
  course: string;
  yearOfStudy: string;
  bio: string;
  interests: string[];
  photos: string[];
}

const EMPTY: Form = {
  displayName: "",
  birthDate: "",
  gender: [],
  interestedIn: [],
  university: [],
  mode: ["friends"], // new users start in Friends Mode
  course: "",
  yearOfStudy: "",
  bio: "",
  interests: [],
  photos: [],
};

const toForm = (p: ProfileDto): Form => ({
  displayName: p.displayName,
  birthDate: p.birthDate,
  gender: [p.gender],
  interestedIn: p.interestedIn,
  university: [p.university],
  mode: [p.mode],
  course: p.course ?? "",
  yearOfStudy: p.yearOfStudy ? String(p.yearOfStudy) : "",
  bio: p.bio ?? "",
  interests: p.interests,
  photos: p.photos,
});

/** First-time profile creation (the Profile tab shows the read-only preview once a profile exists). */
export function ProfileSetupScreen() {
  const { user } = useAuth();
  const { setProfile } = useProfile();
  const navigation = useNavigation<{ navigate: (screen: string) => void }>();
  const [form, setForm] = useState<Form>(EMPTY);
  const [exists, setExists] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  // The whole app (tab bar, chips, buttons) previews the mode picked here, before anything is saved. Cleared when this
  // form goes away (saved, or left), at which point the profile's own mode applies.
  const { setPreviewMode } = useThemePreview();
  const pickedMode = form.mode[0];
  useEffect(() => {
    setPreviewMode(pickedMode ?? null);
    return () => setPreviewMode(null);
  }, [pickedMode, setPreviewMode]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = await profileApi.get();
      if (p) {
        setForm(toForm(p));
        setExists(true);
      }
    } catch (e) {
      setMessage({ text: isApiError(e) ? e.message : "Could not load your profile.", ok: false });
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setMessage(null);
    const errs: Record<string, string> = {};
    const birthError = validateBirthdate(form.birthDate); // chosen, a real date and 18 or older
    if (birthError) errs.birthDate = birthError;
    const year = form.yearOfStudy.trim() ? Number(form.yearOfStudy) : undefined;
    const parsed = profileSchema.safeParse({
      displayName: form.displayName,
      birthDate: form.birthDate,
      gender: form.gender[0],
      interestedIn: form.interestedIn,
      university: form.university[0],
      mode: form.mode[0],
      course: form.course.trim() || undefined,
      yearOfStudy: year,
      bio: form.bio.trim() || undefined,
      interests: form.interests,
      photos: form.photos,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) errs[String(issue.path[0])] ??= issue.message;
    }
    if (!parsed.success || errs.birthDate) {
      setErrors(errs);
      return setMessage({ text: "Fix the highlighted fields.", ok: false });
    }
    setErrors({});
    setSaving(true);
    try {
      const saved = await profileApi.save(parsed.data);
      setExists(true);
      setForm(toForm(saved));
      setProfile(saved); // the Profile tab switches to the preview
      setMessage({
        text: saved.profileComplete ? "Profile saved. You can start swiping!" : "Profile saved.",
        ok: true,
      });
    } catch (e) {
      if (isApiError(e) && Array.isArray(e.details)) {
        const next: Record<string, string> = {};
        for (const d of e.details as { path: string; message: string }[])
          next[d.path.split(".")[0] ?? ""] ??= d.message;
        setErrors(next);
      }
      setMessage({ text: isApiError(e) ? e.message : "Could not reach the server.", ok: false });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{exists ? "Your profile" : "Create your profile"}</Text>
        <Text style={styles.sub}>{user?.email}</Text>

        <ChipGroup
          label="What are you here for?"
          options={MODES}
          selected={form.mode}
          onChange={(v) => {
            set("mode", v);
            setPreviewMode(v[0] ?? null); // recolour at once, without waiting for the render
          }}
          format={(m) => MODE_CHOICE_LABEL[m]}
          error={errors.mode}
        />
        <Text style={styles.modeNote}>{MODE_DESCRIPTION[form.mode[0] ?? "friends"]}</Text>
        <Field
          label="Display name"
          value={form.displayName}
          onChangeText={(v) => set("displayName", v)}
          error={errors.displayName}
          maxLength={50}
        />
        <BirthdatePickerField
          value={form.birthDate}
          onChange={(v) => set("birthDate", v)}
          error={errors.birthDate}
        />
        <ChipGroup
          label="Gender"
          options={GENDERS}
          selected={form.gender}
          onChange={(v) => set("gender", v)}
          format={labelize}
          error={errors.gender}
        />
        <ChipGroup
          label="Interested in (used in Dating Mode)"
          options={GENDERS}
          selected={form.interestedIn}
          onChange={(v) => set("interestedIn", v)}
          multi
          format={labelize}
          error={errors.interestedIn}
        />
        <ChipGroup
          label="University"
          options={UNIVERSITIES}
          selected={form.university}
          onChange={(v) => set("university", v)}
          error={errors.university}
        />
        <Field
          label="Course"
          value={form.course}
          onChangeText={(v) => set("course", v)}
          error={errors.course}
          maxLength={100}
        />
        <ChipGroup
          label="Year of study (optional)"
          options={YEAR_CHOICES}
          selected={form.yearOfStudy ? [form.yearOfStudy] : []}
          format={(v) => formatYearOfStudy(Number(v))}
          // tapping the chosen year again clears it
          onChange={([v]) => set("yearOfStudy", v === form.yearOfStudy ? "" : (v ?? ""))}
          error={errors.yearOfStudy}
        />
        <Field
          label="Bio"
          value={form.bio}
          onChangeText={(v) => set("bio", v)}
          error={errors.bio}
          multiline
          maxLength={500}
          style={{ minHeight: 90, textAlignVertical: "top" }}
        />
        <InterestTagsEditor
          presets={INTEREST_OPTIONS}
          selected={form.interests}
          onChange={(v) => set("interests", v)}
          error={errors.interests}
        />

        <PhotoListEditor
          photos={form.photos}
          onChange={(photos) => set("photos", photos)}
          error={errors.photos}
        />

        {message ? (
          <Text style={[styles.message, { color: message.ok ? "#1f8a4c" : colors.danger }]}>
            {message.text}
          </Text>
        ) : null}
        <Button
          title={exists ? "Save changes" : "Create profile"}
          onPress={save}
          loading={saving}
        />
        <Button
          title="Take or retake the Values Interview"
          variant="outline"
          onPress={() => navigation.navigate("ValuesInterview")}
          style={{ marginTop: spacing.md }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.md, paddingBottom: spacing.lg * 2 },
  title: { fontSize: 26, fontWeight: "800", color: colors.text },
  sub: { color: colors.muted, marginBottom: spacing.md },
  modeNote: { color: colors.muted, fontSize: 13, marginTop: -spacing.xs, marginBottom: spacing.md },
  warn: { color: colors.danger, marginBottom: spacing.md, fontWeight: "600" },
  label: { fontSize: 13, fontWeight: "600", color: colors.muted, marginBottom: spacing.xs },
  message: { marginBottom: spacing.md, fontWeight: "600" },
});
