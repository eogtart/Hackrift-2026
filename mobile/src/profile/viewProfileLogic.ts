import { formatYearOfStudy, type MatchProfileResponse, type Mode } from "@hackrift/shared";
import type { ChatRoomTarget } from "../chat/chatLogic";

/** Params of the ViewProfile route (a stack screen above ChatRoom, so Back returns to the chat). */
export interface ViewProfileParams {
  matchId: string;
  /** The mode the match was made in. Missing when the chat was opened some other way: the server's answer is used then. */
  matchMode?: Mode;
}

/** What tapping the partner in the chat header opens. */
export const viewProfileParams = (
  t: Pick<ChatRoomTarget, "matchId" | "matchMode">,
): ViewProfileParams => ({
  matchId: t.matchId,
  ...(t.matchMode ? { matchMode: t.matchMode } : {}),
});

/** "NUS · Computer Science · Year 2" */
export const profileSubtitle = (
  p: Pick<MatchProfileResponse["profile"], "university" | "course" | "yearOfStudy">,
) =>
  [p.university, p.course, p.yearOfStudy ? formatYearOfStudy(p.yearOfStudy) : null]
    .filter(Boolean)
    .join(" · ");

/** The match's own mode: the server's answer is authoritative (it is immutable), else the one passed in the route. */
export const pickMatchMode = (
  param: Mode | undefined,
  loaded: MatchProfileResponse | null,
): Mode | undefined => loaded?.matchMode ?? param;

export const profileLoadError = (e: { status?: number } | null | undefined): string =>
  e?.status === 404 ? "This match is no longer available." : "Could not load this profile.";
