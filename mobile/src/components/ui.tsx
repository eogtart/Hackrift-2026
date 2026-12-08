import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { useTheme } from "../mode/themeContext";
import { colors, spacing } from "../theme";

export function Button(props: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "outline" | "danger";
  /** Overrides the primary background, e.g. a match's own mode colour. */
  color?: string;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { title, onPress, variant = "primary", color, disabled, loading, style } = props;
  const off = disabled || loading;
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      onPress={onPress}
      disabled={off}
      style={[
        styles.button,
        variant === "primary" && { backgroundColor: color ?? theme.primary },
        variant !== "primary" && styles.buttonOutline,
        variant === "danger" && { borderColor: colors.danger },
        off && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === "primary" ? theme.onPrimary : colors.text} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            variant === "primary" && { color: theme.onPrimary },
            variant === "danger" && { color: colors.danger },
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string; error?: string }) {
  const { label, error, style, ...input } = props;
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        {...input}
        style={[styles.input, error ? { borderColor: colors.danger } : null, style]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: theme.primary }]}
    >
      <Text style={[styles.chipText, selected && { color: theme.onPrimary }]}>{label}</Text>
    </Pressable>
  );
}

/** Wrapping row of chips. `multi` toggles membership in `selected`; otherwise picking replaces it. */
export function ChipGroup<T extends string>(props: {
  label: string;
  options: readonly T[];
  selected: readonly T[];
  onChange: (next: T[]) => void;
  multi?: boolean;
  format?: (v: T) => string;
  error?: string;
}) {
  const { label, options, selected, onChange, multi, format, error } = props;
  const toggle = (o: T) =>
    onChange(
      multi ? (selected.includes(o) ? selected.filter((s) => s !== o) : [...selected, o]) : [o],
    );
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chipRow}>
        {options.map((o) => (
          <Chip
            key={o}
            label={format ? format(o) : o}
            selected={selected.includes(o)}
            onPress={() => toggle(o)}
          />
        ))}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export function Centered({ children }: { children: ReactNode }) {
  return <View style={styles.centered}>{children}</View>;
}

export const labelize = (v: string) => v.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
  buttonOutline: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  buttonText: { fontSize: 16, fontWeight: "600", color: colors.text },
  disabled: { opacity: 0.45 },
  field: { marginBottom: spacing.md },
  label: { fontSize: 13, fontWeight: "600", color: colors.muted, marginBottom: spacing.xs },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  error: { color: colors.danger, fontSize: 13, marginTop: spacing.xs },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.chip,
  },
  chipText: { fontSize: 14, color: colors.text },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg },
});
