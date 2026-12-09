import { MIN_AGE, ageFromBirthDate } from "@hackrift/shared";

/** Oldest age the server accepts. */
const MAX_AGE_YEARS = 100;

/** Earliest date the picker offers (1 January 1970). */
export const MIN_BIRTHDATE_PICK = new Date(1970, 0, 1);

/** min / max attributes ("YYYY-MM-DD") for the browser's <input type="date">. */
export const webDateBounds = (now: Date, earliest: Date = MIN_BIRTHDATE_PICK) => ({
  min: formatLocalDate(earliest),
  max: formatLocalDate(now),
});

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/**
 * "YYYY-MM-DD" from the date the user PICKED, using local getters. Never toISOString(): that converts to UTC, and in
 * UTC+8 a pick of 31 May at 00:30 would come out as 30 May.
 */
export const formatLocalDate = (d: Date): string =>
  `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** A "YYYY-MM-DD" string as a local-midnight Date, or null when it is not a real calendar date. */
export function parseLocalDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  // new Date rolls 31 Feb over to March: a real date round-trips unchanged
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d
    ? date
    : null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "31 May 2004", or the placeholder when nothing is chosen yet. */
export function displayBirthdate(value: string, placeholder = "Select your birthdate"): string {
  const d = parseLocalDate(value);
  return d ? `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : placeholder;
}

/** Where the picker opens when nothing is chosen: about 20 years ago, so a typical student's birth year is close. */
export function defaultPickerDate(now: Date = new Date()): Date {
  return new Date(now.getFullYear() - 20, now.getMonth(), Math.min(now.getDate(), 28));
}

/** The date the picker should show: the chosen one, else the default. */
export const pickerDateFor = (value: string, now: Date = new Date()): Date =>
  parseLocalDate(value) ?? defaultPickerDate(now);

/**
 * The value to store after the Android picker closed: its "set" event gives the date, a dismissed picker gives null
 * (nothing changes). On Android the picker is closed BEFORE this is stored.
 */
export const birthdateFromPickerEvent = (
  eventType: string | undefined,
  date: Date | undefined,
): string | null => (eventType === "set" && date ? formatLocalDate(date) : null);

/** The message for the field, or null when the birthdate is fine: chosen, a real date, 18 or older (and sane). */
export function validateBirthdate(value: string, now: Date = new Date()): string | null {
  if (!value) return "Select your birthdate";
  const d = parseLocalDate(value);
  if (!d) return "Select a valid birthdate";
  if (d.getTime() > now.getTime()) return "Birthdate cannot be in the future";
  // the same rule the server applies (whole years, UTC calendar)
  const age = ageFromBirthDate(value, now);
  if (age < MIN_AGE) return `You must be at least ${MIN_AGE}`;
  if (age > MAX_AGE_YEARS) return "Enter a valid birthdate";
  return null;
}
