import { MAX_INTEREST_LENGTH, MAX_INTERESTS } from "@hackrift/shared";

export type TagResult = { ok: true; value: string[] } | { ok: false; error: string };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Adds one interest tag typed by the user. Trims it; refuses an empty one, one longer than 25 characters, a
 * case-insensitive duplicate ("coffee" when "Coffee" is there) and anything past 15 tags. The message is what the
 * form shows under the input. The tag keeps the capitalisation it was typed with.
 */
export function addInterestTag(current: readonly string[], raw: string): TagResult {
  const tag = raw.trim();
  if (!tag) return { ok: false, error: "Type a tag first." };
  if (tag.length > MAX_INTEREST_LENGTH)
    return { ok: false, error: `Tags can be up to ${MAX_INTEREST_LENGTH} characters.` };
  const dupe = current.find((c) => same(c, tag));
  if (dupe) return { ok: false, error: `"${dupe}" is already in your interests.` };
  if (current.length >= MAX_INTERESTS)
    return { ok: false, error: `You can add up to ${MAX_INTERESTS} interests.` };
  return { ok: true, value: [...current, tag] };
}

export const removeInterestTag = (current: readonly string[], tag: string): string[] =>
  current.filter((c) => !same(c, tag));

/** A preset chip tapped: removes it when selected, otherwise adds it under the same rules as a typed tag. */
export function toggleInterestTag(current: readonly string[], tag: string): TagResult {
  return current.some((c) => same(c, tag))
    ? { ok: true, value: removeInterestTag(current, tag) }
    : addInterestTag(current, tag);
}

export const isSelectedTag = (current: readonly string[], tag: string): boolean =>
  current.some((c) => same(c, tag));

export const interestCounter = (current: readonly string[]) => `${current.length}/${MAX_INTERESTS}`;
