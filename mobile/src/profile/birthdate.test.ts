import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { YEAR_OF_STUDY_OPTIONS, formatYearOfStudy } from "@hackrift/shared";
import {
  birthdateFromPickerEvent,
  defaultPickerDate,
  displayBirthdate,
  formatLocalDate,
  parseLocalDate,
  pickerDateFor,
  validateBirthdate,
} from "./birthdate";
import { yearLabel } from "../swipe/filterLogic";
import { profileSubtitle } from "./viewProfileLogic";

const NOW = new Date(2026, 11, 8, 12, 0, 0); // 8 Dec 2026, local

describe("formatLocalDate / parseLocalDate (local parts, never UTC)", () => {
  it("a pick shortly after local midnight keeps its day (toISOString would shift it in UTC+8)", () => {
    expect(formatLocalDate(new Date(2004, 4, 31, 0, 30))).toBe("2004-05-31");
    expect(formatLocalDate(new Date(2004, 4, 31, 23, 59))).toBe("2004-05-31");
    expect(formatLocalDate(new Date(2004, 0, 1, 0, 5))).toBe("2004-01-01");
  });
  it("pads month, day and year", () => {
    expect(formatLocalDate(new Date(2003, 1, 4))).toBe("2003-02-04");
    expect(formatLocalDate(new Date(1999, 11, 31))).toBe("1999-12-31");
  });
  it("round-trips and rejects impossible dates", () => {
    for (const s of ["2004-05-31", "2000-02-29", "1970-01-01"])
      expect(formatLocalDate(parseLocalDate(s)!)).toBe(s);
    expect(parseLocalDate("2001-02-29")).toBeNull(); // not a leap year
    expect(parseLocalDate("2004-13-01")).toBeNull();
    expect(parseLocalDate("2004-04-31")).toBeNull();
    expect(parseLocalDate("31/05/2004")).toBeNull();
    expect(parseLocalDate("")).toBeNull();
  });
  it("parsing gives local midnight of that day", () => {
    const d = parseLocalDate("2004-05-31")!;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2004, 4, 31, 0]);
  });
});

describe("display and picker defaults", () => {
  it("shows '31 May 2004', or the placeholder when empty or invalid", () => {
    expect(displayBirthdate("2004-05-31")).toBe("31 May 2004");
    expect(displayBirthdate("2003-02-04")).toBe("4 Feb 2003");
    expect(displayBirthdate("")).toBe("Select your birthdate");
    expect(displayBirthdate("garbage")).toBe("Select your birthdate");
  });
  it("opens about 20 years back when nothing is chosen, and on the chosen date otherwise", () => {
    const d = defaultPickerDate(NOW);
    expect(d.getFullYear()).toBe(2006);
    expect(pickerDateFor("", NOW).getFullYear()).toBe(2006);
    expect(formatLocalDate(pickerDateFor("2001-03-09", NOW))).toBe("2001-03-09");
    // 31 Jan minus 20 years stays a valid day in every month
    expect(defaultPickerDate(new Date(2026, 1, 28)).getMonth()).toBe(1);
  });
  it("the Android picker stores a date only for a 'set' event; dismissing changes nothing", () => {
    const picked = new Date(2004, 4, 31, 0, 30);
    expect(birthdateFromPickerEvent("set", picked)).toBe("2004-05-31");
    expect(birthdateFromPickerEvent("dismissed", picked)).toBeNull();
    expect(birthdateFromPickerEvent("neutralButtonPressed", picked)).toBeNull();
    expect(birthdateFromPickerEvent("set", undefined)).toBeNull();
  });
});

describe("validateBirthdate (18+ on submit)", () => {
  it("asks for a date when none was chosen", () => {
    expect(validateBirthdate("", NOW)).toBe("Select your birthdate");
  });
  it("accepts someone who is 18 today or older", () => {
    expect(validateBirthdate("2008-12-08", NOW)).toBeNull(); // turns 18 today
    expect(validateBirthdate("2008-12-01", NOW)).toBeNull();
    expect(validateBirthdate("2004-05-31", NOW)).toBeNull();
    expect(validateBirthdate("1970-01-01", NOW)).toBeNull();
  });
  it("refuses anyone under 18, even by a day", () => {
    expect(validateBirthdate("2008-12-09", NOW)).toBe("You must be at least 18");
    expect(validateBirthdate("2015-06-01", NOW)).toBe("You must be at least 18");
  });
  it("refuses the future, impossible dates and absurd ages", () => {
    expect(validateBirthdate("2027-01-01", NOW)).toBe("Birthdate cannot be in the future");
    expect(validateBirthdate("2001-02-30", NOW)).toBe("Select a valid birthdate");
    expect(validateBirthdate("1900-01-01", NOW)).toBe("Enter a valid birthdate");
  });
});

describe("year of study wording", () => {
  it("the filter, the card subtitle and the shared helper agree: Year 1 to Year 4 and Graduate", () => {
    expect(YEAR_OF_STUDY_OPTIONS.map((y) => yearLabel(String(y)))).toEqual([
      "Year 1",
      "Year 2",
      "Year 3",
      "Year 4",
      "Graduate",
    ]);
    expect(yearLabel("Any")).toBe("Any");
    expect(profileSubtitle({ university: "NUS", course: "CS", yearOfStudy: 5 })).toBe(
      "NUS · CS · Graduate",
    );
    expect(profileSubtitle({ university: "NUS", course: "CS", yearOfStudy: 4 })).toBe(
      "NUS · CS · Year 4",
    );
    expect(formatYearOfStudy(5)).toBe("Graduate");
  });
});

describe("screens", () => {
  // comments removed: they may mention toISOString on purpose
  const read = (rel: string) =>
    fs
      .readFileSync(path.join(__dirname, "..", rel), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
  it("setup uses the calendar field and the year chips; no YYYY-MM-DD text input is left", () => {
    const setup = read("screens/ProfileSetupScreen.tsx");
    expect(setup).toMatch(/<BirthdatePickerField/);
    expect(setup).not.toMatch(/YYYY-MM-DD/);
    expect(setup).not.toMatch(/numbers-and-punctuation/);
    expect(setup).toMatch(/validateBirthdate\(form\.birthDate\)/);
    expect(setup).toMatch(/formatYearOfStudy\(Number\(v\)\)/);
  });
  it("edit shows the birthdate and year as locked text (they cannot be changed after setup)", () => {
    const edit = read("screens/ProfileEditScreen.tsx");
    expect(edit).toMatch(/displayBirthdate\(profile\.birthDate\)/);
    expect(edit).toMatch(/formatYearOfStudy\(profile\.yearOfStudy\)/);
  });
  it("the swipe card uses the shared wording", () => {
    expect(read("components/DeckCardView.tsx")).toMatch(/formatYearOfStudy\(card\.yearOfStudy\)/);
  });
  it("the picker: calendar icon, 1970 to today, closes first on Android, Done on iOS, local formatting only", () => {
    const f = read("components/BirthdatePickerField.tsx");
    expect(f).toMatch(/name="calendar-outline"/);
    expect(f).toMatch(/mode: "date"/);
    expect(f).toMatch(/minimumDate: MIN_BIRTHDATE_PICK/);
    expect(f).toMatch(/maximumDate: new Date\(\)/);
    expect(f).toMatch(/setShow\(false\);[^]*birthdateFromPickerEvent/);
    expect(f).toMatch(/title="Done"/);
    expect(f).toMatch(/display="spinner"/);
    expect(f).not.toMatch(/toISOString/);
    expect(read("profile/birthdate.ts")).not.toMatch(/toISOString/);
  });
  it("1 January 1970 is the earliest pick", () => {
    expect(read("profile/birthdate.ts")).toMatch(/new Date\(1970, 0, 1\)/);
  });
});
