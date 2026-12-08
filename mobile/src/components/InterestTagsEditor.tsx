import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { MAX_INTEREST_LENGTH } from "@hackrift/shared";
import { useTheme } from "../mode/themeContext";
import {
  addInterestTag,
  interestCounter,
  isSelectedTag,
  removeInterestTag,
  toggleInterestTag,
} from "../profile/interestTags";
import { colors, spacing } from "../theme";
import { Button } from "./ui";

/**
 * Interests for the profile forms: the preset chips (tap to select), a field for custom tags (max 25 characters, up to
 * 15 tags in total, no case-insensitive duplicates) and the chosen tags as removable chips. Rule violations are shown
 * under the input; `onChange` only ever receives valid lists.
 */
export function InterestTagsEditor({
  selected,
  onChange,
  presets,
  error,
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  presets: readonly string[];
  /** An error from the parent (e.g. the server's). */
  error?: string;
}) {
  const theme = useTheme();
  const [text, setText] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const add = () => {
    const res = addInterestTag(selected, text);
    if (!res.ok) return setLocalError(res.error);
    setLocalError(null);
    setText("");
    onChange(res.value);
  };
  const togglePreset = (p: string) => {
    const res = toggleInterestTag(selected, p);
    if (!res.ok) return setLocalError(res.error);
    setLocalError(null);
    onChange(res.value);
  };
  const shown = localError ?? error;

  return (
    <View style={styles.wrap} testID="interest-tags-editor">
      <Text style={styles.label}>Interests ({interestCounter(selected)})</Text>
      <View style={styles.row}>
        {presets.map((p) => {
          const on = isSelectedTag(selected, p);
          return (
            <Pressable
              key={p}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => togglePreset(p)}
              style={[styles.chip, on && { backgroundColor: theme.primary }]}
            >
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[styles.chipText, on && { color: theme.onPrimary }]}
              >
                {p}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.inputRow}>
        <TextInput
          testID="custom-tag-input"
          style={[styles.input, shown ? { borderColor: colors.danger } : null]}
          value={text}
          onChangeText={(t) => {
            setText(t);
            setLocalError(null);
          }}
          onSubmitEditing={add}
          maxLength={MAX_INTEREST_LENGTH}
          placeholder="Add custom tag..."
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
        />
        <Button
          title="Add"
          onPress={add}
          disabled={!text.trim()}
          color={theme.primary}
          style={styles.addButton}
        />
      </View>
      {shown ? (
        <Text style={styles.error} testID="interest-error">
          {shown}
        </Text>
      ) : null}

      {selected.length > 0 ? (
        <View style={styles.row} testID="selected-tags">
          {selected.map((t) => (
            <View
              key={t.toLowerCase()}
              style={[styles.tag, { borderColor: theme.primary, backgroundColor: theme.tint }]}
            >
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[styles.tagText, { color: theme.primary }]}
              >
                {t}
              </Text>
              <Pressable
                testID={`remove-tag-${t}`}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${t}`}
                hitSlop={8}
                onPress={() => {
                  setLocalError(null);
                  onChange(removeInterestTag(selected, t));
                }}
              >
                <Text style={[styles.x, { color: theme.primary }]}>×</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.md },
  label: { fontSize: 14, fontWeight: "700", color: colors.text, marginBottom: spacing.xs },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.sm },
  chip: {
    backgroundColor: colors.chip,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: "100%",
  },
  chipText: { fontSize: 14, fontWeight: "600", color: colors.text },
  inputRow: { flexDirection: "row", gap: spacing.sm, alignItems: "center" },
  input: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text,
  },
  addButton: { minHeight: 46, paddingHorizontal: 18 },
  error: { color: colors.danger, marginTop: spacing.xs },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingLeft: 12,
    paddingRight: 10,
    paddingVertical: 6,
    maxWidth: "100%",
    marginTop: spacing.xs,
  },
  tagText: { fontSize: 14, fontWeight: "700", flexShrink: 1 },
  x: { fontSize: 18, fontWeight: "800", lineHeight: 20 },
});
