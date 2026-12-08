import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { FILTER_ANY, INTEREST_OPTIONS } from "@hackrift/shared";
import { useTheme } from "../mode/themeContext";
import {
  EMPTY_FILTERS,
  FILTER_UNIVERSITIES,
  filterInterestOptions,
  universityChoice,
  withUniversity,
  withYear,
  yearChoice,
  yearLabel,
  type SwipeFilters,
} from "../swipe/filterLogic";
import { YEAR_OF_STUDY_OPTIONS } from "@hackrift/shared";
import { colors, spacing } from "../theme";
import { Button, ChipGroup } from "./ui";

const UNIVERSITY_CHOICES = [FILTER_ANY, ...FILTER_UNIVERSITIES];
const YEAR_CHOICES = [FILTER_ANY, ...YEAR_OF_STUDY_OPTIONS.map(String)];

/**
 * "Filters" sheet of the Swipe screen: university, year of study, partial course text and interests (the standard
 * ones plus the user's own tags). Edits a draft; "Apply Filters" commits it, "Reset Filters" clears everything and
 * commits that, and closing the sheet any other way discards the draft.
 */
export function SwipeFilterModal({
  visible,
  filters,
  ownInterests,
  onApply,
  onReset,
  onClose,
}: {
  visible: boolean;
  filters: SwipeFilters;
  ownInterests: readonly string[];
  onApply: (next: SwipeFilters) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [draft, setDraft] = useState<SwipeFilters>(filters);
  // Every time the sheet opens it starts from what is applied now.
  useEffect(() => {
    if (visible) setDraft(filters);
  }, [visible, filters]);

  const interests = filterInterestOptions(INTEREST_OPTIONS, ownInterests);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close filters" />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.sheetWrap}
        >
          <View style={styles.sheet} testID="swipe-filter-modal">
            <View style={styles.titleRow}>
              <Text style={styles.title}>Filters</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={onClose}
                hitSlop={10}
              >
                <Text style={[styles.close, { color: theme.primary }]}>Done</Text>
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
              <ChipGroup
                label="University"
                options={UNIVERSITY_CHOICES}
                selected={[universityChoice(draft)]}
                onChange={([v]) => setDraft((d) => withUniversity(d, v ?? FILTER_ANY))}
              />
              <ChipGroup
                label="Year of study"
                options={YEAR_CHOICES}
                selected={[yearChoice(draft)]}
                format={yearLabel}
                onChange={([v]) => setDraft((d) => withYear(d, v ?? FILTER_ANY))}
              />
              <Text style={styles.label}>Course</Text>
              <TextInput
                testID="filter-course-input"
                style={styles.input}
                value={draft.course}
                onChangeText={(course) => setDraft((d) => ({ ...d, course }))}
                placeholder="e.g. Computer Science"
                placeholderTextColor={colors.muted}
                maxLength={100}
                autoCorrect={false}
                returnKeyType="done"
              />
              <ChipGroup
                label={
                  draft.interests.length
                    ? `Shared interests (${draft.interests.length} selected, any match)`
                    : "Shared interests (any match)"
                }
                options={interests}
                selected={draft.interests}
                multi
                onChange={(interestsNext) => setDraft((d) => ({ ...d, interests: interestsNext }))}
              />
            </ScrollView>
            <View style={styles.actions}>
              <Button
                title="Reset Filters"
                variant="outline"
                onPress={() => {
                  setDraft(EMPTY_FILTERS);
                  onReset();
                }}
                style={styles.half}
              />
              <Button
                title="Apply Filters"
                color={theme.primary}
                onPress={() => onApply({ ...draft, course: draft.course.trim() })}
                style={styles.half}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  sheetWrap: { width: "100%", maxHeight: "88%" },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: spacing.md,
    maxHeight: "100%",
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  title: { fontSize: 20, fontWeight: "800", color: colors.text },
  close: { fontSize: 16, fontWeight: "700" },
  body: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  label: { fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: spacing.xs },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text,
    marginBottom: spacing.md,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  half: { flex: 1 },
});
