import { newMatchPayloadSchema, type MatchPartner, type Mode } from "@hackrift/shared";

export interface ActiveMatch {
  /** null only when the swipe response carried an id we could not trust: the modal then opens the chat list. */
  matchId: string | null;
  /** The mode the match was made in: the modal and the chat use its colours, not the user's current mode. */
  mode: Mode;
  partner: MatchPartner;
}

/** A `newMatch` socket payload is untrusted input: accept only the exact shape the server sends. */
export function parseNewMatch(payload: unknown): ActiveMatch | null {
  const res = newMatchPayloadSchema.safeParse(payload);
  return res.success ? res.data : null;
}

/**
 * Lets each match be shown once. The person who completes a match hears about it twice (the swipe response AND the
 * `newMatch` event, in either order); whoever arrives second is dropped. A match without a trusted id cannot be
 * de-duplicated and is always shown.
 */
export function createMatchGate() {
  const shown = new Set<string>();
  return {
    claim(matchId: string | null): boolean {
      if (matchId === null) return true;
      if (shown.has(matchId)) return false;
      shown.add(matchId);
      return true;
    },
  };
}
