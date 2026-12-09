import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../mode/themeContext";
import {
  MIN_BIRTHDATE_PICK,
  birthdateFromPickerEvent,
  displayBirthdate,
  formatLocalDate,
  pickerDateFor,
} from "../profile/birthdate";
import { colors, spacing } from "../theme";
import { Button } from "./ui";

/**
 * Birthdate chosen with the system calendar instead of typing YYYY-MM-DD. `value` / `onChange` use "YYYY-MM-DD" (built
 * from local date parts, so a pick never shifts a day in UTC+8). The picker opens about 20 years back and spans
 * 1 January 1970 to today. Android: the dialog closes in onChange, before the value is stored. iOS: a spinner in a
 * sheet with a Done button.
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
  const theme = useTheme();
  const [show, setShow] = useState(false);
  const [iosDraft, setIosDraft] = useState<Date>(() => pickerDateFor(value));

  const open = () => {
    setIosDraft(pickerDateFor(value));
    setShow(true);
  };
  const common = {
    mode: "date" as const,
    minimumDate: MIN_BIRTHDATE_PICK,
    maximumDate: new Date(),
  };

  const onAndroidChange = (event: DateTimePickerEvent, date?: Date) => {
    setShow(false); // close first: otherwise Android re-opens the dialog on the next render
    const next = birthdateFromPickerEvent(event.type, date);
    if (next) onChange(next);
  };

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        testID="birthdate-field"
        accessibilityRole="button"
        accessibilityLabel={`Birth date: ${displayBirthdate(value)}`}
        onPress={open}
        style={({ pressed }) => [
          styles.input,
          error ? { borderColor: colors.danger } : null,
          pressed && { opacity: 0.7 },
        ]}
      >
        <Text style={[styles.text, !value && { color: colors.muted }]}>
          {displayBirthdate(value)}
        </Text>
        <Ionicons name="calendar-outline" size={20} color={theme.primary} />
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {show && Platform.OS === "android" ? (
        <DateTimePicker
          {...common}
          value={pickerDateFor(value)}
          display="default"
          onChange={onAndroidChange}
        />
      ) : null}

      {Platform.OS === "ios" ? (
        <Modal
          visible={show}
          transparent
          animationType="slide"
          onRequestClose={() => setShow(false)}
        >
          <View style={styles.overlay}>
            <Pressable style={styles.backdrop} onPress={() => setShow(false)} />
            <View style={styles.sheet}>
              <DateTimePicker
                {...common}
                value={iosDraft}
                display="spinner"
                onChange={(_e, date) => date && setIosDraft(date)}
              />
              <Button
                title="Done"
                color={theme.primary}
                onPress={() => {
                  onChange(formatLocalDate(iosDraft));
                  setShow(false);
                }}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing.md },
  label: { fontSize: 13, fontWeight: "600", color: colors.muted, marginBottom: spacing.xs },
  input: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  text: { fontSize: 16, color: colors.text },
  error: { color: colors.danger, marginTop: spacing.xs },
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: spacing.md,
  },
});
