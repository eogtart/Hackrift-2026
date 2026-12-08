import {
  LABEL_PRESETS,
  MAX_LABEL_LENGTH,
  labelOf,
  updateMatchLabelSchema,
  type LabelChangedPayload,
  type MatchSummaryDto,
  type Mode,
  type UnreadNotification,
} from "@hackrift/shared";

export { LABEL_PRESETS, MAX_LABEL_LENGTH };

/** The quick picks of the Edit Label sheet. */
export const labelPresets = (): readonly string[] => LABEL_PRESETS;

/** Trims and validates what the user typed or picked, with the server's own rule. */
export function normalizeLabel(
  raw: string,
): { ok: true; label: string } | { ok: false; error: string } {
  const res = updateMatchLabelSchema.safeParse({ label: raw });
  return res.success
    ? { ok: true, label: res.data.label }
    : { ok: false, error: res.error.issues[0]?.message ?? "Enter a label" };
}

/** The text shown in a chat's badge: the match's label, defaulting by mode. Mode only picks the colour and emoji. */
export const badgeLabel = (m: { label?: string | null; mode?: string | null }): string =>
  labelOf(m);

/** The same list with one chat renamed. Same array when the chat is unknown or already has that label. */
export function applyLabel(
  matches: MatchSummaryDto[],
  matchId: string,
  label: string,
): MatchSummaryDto[] {
  const i = matches.findIndex((m) => m.id === matchId);
  if (i < 0 || matches[i]!.label === label) return matches;
  return matches.map((m, j) => (j === i ? { ...m, label } : m));
}

/** What a chat is called right now, for a screen that may not have the list yet (falls back to the mode's default). */
export function currentLabel(
  matches: readonly MatchSummaryDto[],
  matchId: string,
  fallbackMode: Mode,
): string {
  const m = matches.find((x) => x.id === matchId);
  return m ? labelOf(m) : labelOf({ mode: fallbackMode });
}

/** The banner text for a live labelChanged event. */
export const labelChangedMessage = (p: Pick<LabelChangedPayload, "updatedByName" | "label">) =>
  `${p.updatedByName} changed your chat label to ${p.label}.`;

/** A line to show in the banner. `id` makes repeated identical texts distinct. */
export interface Notice {
  id: string;
  message: string;
}

export const noticeFromUnread = (n: UnreadNotification): Notice => ({
  id: `unread-${n.id}`,
  message: n.message,
});

/** Appends notices, skipping ids already queued. */
export function enqueueNotices(queue: readonly Notice[], incoming: readonly Notice[]): Notice[] {
  const seen = new Set(queue.map((n) => n.id));
  const fresh = incoming.filter((n) => !seen.has(n.id));
  return fresh.length ? [...queue, ...fresh] : (queue as Notice[]);
}

export const dropNotice = (queue: readonly Notice[], id: string): Notice[] =>
  queue.some((n) => n.id === id) ? queue.filter((n) => n.id !== id) : (queue as Notice[]);

/** The entries of the "..." menu of a chat. `destructive` ones are drawn in red. */
export const MATCH_MENU_ITEMS = [
  { key: "profile", label: "View Profile", destructive: false },
  { key: "label", label: "Edit Label", destructive: false },
  { key: "unmatch", label: "Unmatch", destructive: true },
] as const;
export type MatchMenuKey = (typeof MATCH_MENU_ITEMS)[number]["key"];
