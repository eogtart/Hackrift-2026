import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  EMPTY_FILTERS,
  FILTER_UNIVERSITIES,
  activeFilterCount,
  deckQueryString,
  filterInterestOptions,
  hasActiveFilters,
  toDeckFilters,
  universityChoice,
  withUniversity,
  withYear,
  yearChoice,
  yearLabel,
  type SwipeFilters,
} from "./filterLogic";

const f = (over: Partial<SwipeFilters> = {}): SwipeFilters => ({ ...EMPTY_FILTERS, ...over });

describe("active filters", () => {
  it("none by default; each field counts; a blank course does not", () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters(f({ course: "   " }))).toBe(false);
    expect(hasActiveFilters(f({ university: "NUS" }))).toBe(true);
    expect(hasActiveFilters(f({ yearOfStudy: 1 }))).toBe(true);
    expect(hasActiveFilters(f({ course: "Law" }))).toBe(true);
    expect(hasActiveFilters(f({ interests: ["Art"] }))).toBe(true);
    expect(activeFilterCount(f({ university: "NUS", course: "x", interests: ["a", "b"] }))).toBe(3);
  });
});

describe("deckQueryString", () => {
  it("is empty without filters, and only sends reset when asked", () => {
    expect(deckQueryString(EMPTY_FILTERS)).toBe("");
    expect(deckQueryString(EMPTY_FILTERS, true)).toBe("?reset=true");
  });
  it("sends only active filters, trimmed and URL-encoded (so C++ survives), interests repeated", () => {
    expect(
      deckQueryString(
        f({
          university: "NUS",
          yearOfStudy: 2,
          course: "  C++ Club ",
          interests: ["Board games", "R&B, live"],
        }),
      ),
    ).toBe(
      "?university=NUS&yearOfStudy=2&course=C%2B%2B%20Club&interests=Board%20games&interests=R%26B%2C%20live",
    );
    expect(deckQueryString(f({ course: "Law" }), true)).toBe("?reset=true&course=Law");
  });
  it("toDeckFilters drops everything that is Any", () => {
    expect(toDeckFilters(EMPTY_FILTERS)).toEqual({});
    expect(toDeckFilters(f({ yearOfStudy: 3, course: " cs " }))).toEqual({
      yearOfStudy: 3,
      course: "cs",
    });
  });
});

describe("picker values", () => {
  it("offers every university but OTHER", () => {
    expect([...FILTER_UNIVERSITIES]).toEqual(["NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS"]);
  });
  it("Any clears a field; a value sets it; the rest is kept", () => {
    const base = f({ university: "NUS", yearOfStudy: 2, course: "Law" });
    expect(universityChoice(base)).toBe("NUS");
    expect(universityChoice(EMPTY_FILTERS)).toBe("Any");
    expect(withUniversity(base, "Any")).toEqual(f({ yearOfStudy: 2, course: "Law" }));
    expect(withUniversity(base, "SMU")).toEqual({ ...base, university: "SMU" });
    expect(withUniversity(base, "nonsense").university).toBeUndefined();
    expect(yearChoice(base)).toBe("2");
    expect(yearChoice(EMPTY_FILTERS)).toBe("Any");
    expect(withYear(base, "Any")).toEqual(f({ university: "NUS", course: "Law" }));
    expect(withYear(base, "4").yearOfStudy).toBe(4);
    expect(yearLabel("3")).toBe("Year 3");
    expect(yearLabel("Any")).toBe("Any");
  });
});

describe("filterInterestOptions", () => {
  it("combines the presets with the user's own tags, each once ignoring case", () => {
    expect(
      filterInterestOptions(["Gym", "Art"], ["Gym", "Rock climbing", "art", "Zine making"]),
    ).toEqual(["Gym", "Art", "Rock climbing", "Zine making"]);
  });
});

describe("wiring", () => {
  const read = (rel: string) => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
  it("the Swipe header has the filters button next to the mode pill and the AI chip, with an active dot", () => {
    const swipe = read("screens/SwipeScreen.tsx");
    expect(swipe).toMatch(
      /<ModePill \/>[\s\S]*<FiltersButton active=\{filtersActive\}[\s\S]*<AiHeaderButton \/>/,
    );
    const btn = read("components/FiltersButton.tsx");
    expect(btn).toMatch(/testID="filters-button"/);
    expect(btn).toMatch(/accessibilityLabel="Filters"/);
    expect(btn).toMatch(/name="options-outline"/);
    expect(btn).toMatch(/\{active \? \(/);
  });
  it("the deck request carries the filters, and an empty filtered deck offers Clear Filters", () => {
    expect(read("screens/SwipeScreen.tsx")).toMatch(/swipeApi\.deck\(reset, filters\)/);
    expect(read("screens/SwipeScreen.tsx")).toMatch(/No profiles match your filters/);
    expect(read("screens/SwipeScreen.tsx")).toMatch(/title="Clear Filters"/);
    expect(read("api/endpoints.ts")).toMatch(/deckQueryString\(filters, reset\)/);
  });
  it("filters live in a provider above the tabs so they persist across tab switches", () => {
    expect(read("../App.tsx")).toMatch(/<SwipeFiltersProvider>/);
  });
  it("the modal has university, year, course and interests controls with Reset and Apply", () => {
    const modal = read("components/SwipeFilterModal.tsx");
    for (const s of [
      'label="University"',
      'label="Year of study"',
      'testID="filter-course-input"',
      "filterInterestOptions\\(INTEREST_OPTIONS, ownInterests\\)",
      'title="Reset Filters"',
      'title="Apply Filters"',
    ])
      expect(modal).toMatch(new RegExp(s));
  });
});
