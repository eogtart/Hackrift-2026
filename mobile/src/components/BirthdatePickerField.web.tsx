import { createElement } from "react";
import { StyleSheet, Text, View } from "react-native";
import { MIN_BIRTHDATE_PICK, webDateBounds } from "../profile/birthdate";
import { colors, spacing } from "../theme";

// The same system font stack react-native-web uses for <Text>, so the input does not fall back to a serif font.
const WEB_FONT =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/**
 * Web version of the birthdate field: the browser's own calendar (<input type="date">), because the native picker does
 * not exist on the web. The value is the same "YYYY-MM-DD" string as on a phone (that is the input's native format, so
 * no Date conversion and no time-zone shift), limited to 1 January 1970 up to today.
 */
export function BirthdatePickerField({
  label = "Birth date (must be 18+)",
  value,
  onChange,
  error,
}: {
  label?: string;
  value: string;
  onChange: (next: string) => void;
  error?: string;
}) {
  const { min, max } = webDateBounds(new Date(), MIN_BIRTHDATE_PICK);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {createElement("input", {
        type: "date",
        "data-testid": "birthdate-field",
        "aria-label": "Birth date",
        value,
        min,
        max,
        // An empty string is what the input reports when the date is cleared or incomplete.
        onChange: (e: { target: { value: string } }) => onChange(e.target.value),
        style: {
          minHeight: 48,
          boxSizing: "border-box",
          width: "100%",
          padding: "0 12px",
          fontSize: 16,
          fontFamily: WEB_FONT,
          color: colors.text,
          backgroundColor: colors.bg,
          border: `1px solid ${error ? colors.danger : colors.border}`,
          borderRadius: 10,
        },
      })}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing.md },
  label: { fontSize: 13, fontWeight: "600", color: colors.muted, marginBottom: spacing.xs },
  error: { color: colors.danger, marginTop: spacing.xs },
});
