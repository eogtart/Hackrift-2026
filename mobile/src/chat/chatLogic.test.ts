import type { DeckCard, MatchSummaryDto, MessageDto } from "@hackrift/shared";
import { describe, expect, it } from "vitest";
import {
  applyNewMessage,
  chatTargetFromMatch,
  removeMatch,
  chatTargetFromPartner,
  partnerFromCard,
  clearUnread,
  formatChatTime,
  formatMessageTime,
  markSentRead,
  mergeMessage,
  mergeMessages,
  readIndicatorId,
  toMatchId,
  totalUnread,
  type ChatMessage,
} from "./chatLogic";

const ME = "u-me";
const OTHER = "u-other";
const msg = (id: string, at: number, over: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  matchId: "m1",
  senderId: OTHER,
  receiverId: ME,
  text: `text ${id}`,
  createdAt: new Date(Date.UTC(2026, 11, 1, 12, 0, at)).toISOString(),
  readAt: null,
  ...over,
});

describe("mergeMessage", () => {
  it("keeps the list newest-first, including out-of-order arrivals", () => {
    let list: ChatMessage[] = [];
    for (const m of [msg("b", 2), msg("a", 1), msg("c", 3)]) list = mergeMessage(list, m);
    expect(list.map((m) => m.id)).toEqual(["c", "b", "a"]);
  });

  it("does not duplicate a message that arrives twice (ack + newMessage event)", () => {
    const once = mergeMessage([], msg("a", 1));
    expect(mergeMessage(once, msg("a", 1))).toHaveLength(1);
  });

  it("replaces the optimistic copy that has the same clientId, in place", () => {
    const optimistic = msg("local-c1", 5, {
      senderId: ME,
      receiverId: OTHER,
      clientId: "c1",
      status: "sending",
    });
    const list = mergeMessage([msg("a", 1)], optimistic);
    const server = msg("srv-1", 6, { senderId: ME, receiverId: OTHER, clientId: "c1" });
    const merged = mergeMessage(list, server);
    expect(merged.map((m) => m.id)).toEqual(["srv-1", "a"]);
    expect(merged[0]!.status).toBeUndefined();
  });

  it("does not lose a read receipt when a stale copy arrives later", () => {
    const read = msg("a", 1, { readAt: "2026-12-01T12:05:00.000Z" });
    expect(mergeMessage([read], msg("a", 1))[0]!.readAt).toBe(read.readAt);
  });

  it("merges a refetched page into live state without duplicates or gaps", () => {
    const live = [msg("d", 4), msg("c", 3)];
    const page = [msg("c", 3), msg("b", 2), msg("a", 1)];
    expect(mergeMessages(live, page).map((m) => m.id)).toEqual(["d", "c", "b", "a"]);
  });

  it("orders identical timestamps deterministically by id", () => {
    const list = mergeMessages([], [msg("a", 1), msg("c", 1), msg("b", 1)]);
    expect(list.map((m) => m.id)).toEqual(["c", "b", "a"]);
  });
});

describe("read receipts", () => {
  const mine = (id: string, at: number, readAt: string | null = null) =>
    msg(id, at, { senderId: ME, receiverId: OTHER, readAt });

  it("markSentRead stamps only the listed, still-unread messages", () => {
    const list = [mine("b", 2), mine("a", 1, "2026-12-01T12:00:30.000Z")];
    const next = markSentRead(list, { messageIds: ["a", "b"], readAt: "2026-12-01T12:09:00.000Z" });
    expect(next[0]!.readAt).toBe("2026-12-01T12:09:00.000Z");
    expect(next[1]!.readAt).toBe("2026-12-01T12:00:30.000Z"); // earlier receipt is kept
    expect(markSentRead(list, { messageIds: [], readAt: "x" })).toEqual(list);
  });

  it("shows Read only under my newest message, and only once it has been read", () => {
    expect(readIndicatorId([mine("b", 2), mine("a", 1, "t")], ME)).toBeNull(); // newest unread, older read
    expect(readIndicatorId([mine("b", 2, "t"), mine("a", 1, "t")], ME)).toBe("b");
    expect(readIndicatorId([msg("x", 3), mine("b", 2, "t")], ME)).toBe("b"); // their newer message is skipped
    expect(readIndicatorId([msg("x", 3)], ME)).toBeNull();
  });

  it("ignores a still-sending optimistic message when picking the indicator", () => {
    const sending = mine("local", 9);
    sending.status = "sending";
    expect(readIndicatorId([sending, mine("b", 2, "t")], ME)).toBe("b");
  });
});

describe("chat list updates", () => {
  const match = (id: string, over: Partial<MatchSummaryDto> = {}): MatchSummaryDto => ({
    id,
    createdAt: "2026-11-30T00:00:00.000Z",
    mode: "friends",
    label: "Friend",
    unreadCount: 0,
    user: { userId: `user-${id}`, displayName: id },
    ...over,
  });
  const live = (matchId: string, over: Partial<MessageDto> = {}): MessageDto => ({
    ...msg("n1", 10),
    matchId,
    ...over,
  });

  it("updates preview + time, bumps unread for incoming messages and moves the chat to the top", () => {
    const list = [match("m1"), match("m2")];
    const next = applyNewMessage(list, live("m2", { text: "hello   there\nfriend" }), ME, null)!;
    expect(next.map((m) => m.id)).toEqual(["m2", "m1"]);
    expect(next[0]).toMatchObject({
      lastMessagePreview: "hello there friend",
      unreadCount: 1,
      lastMessageAt: live("m2").createdAt,
    });
    expect(list[1]!.unreadCount).toBe(0); // input untouched
  });

  it("does not count unread when the chat is open or when I sent it", () => {
    const list = [match("m1", { unreadCount: 2 })];
    expect(applyNewMessage(list, live("m1"), ME, "m1")![0]!.unreadCount).toBe(2);
    expect(
      applyNewMessage(list, live("m1", { senderId: ME, receiverId: OTHER }), ME, null)![0]!
        .unreadCount,
    ).toBe(2);
  });

  it("returns null for a match that is not listed yet so the caller can refetch", () => {
    expect(applyNewMessage([match("m1")], live("brand-new"), ME, null)).toBeNull();
  });

  it("clearUnread returns the SAME array when there is nothing to clear (no pointless state updates)", () => {
    const list = [match("m1", { unreadCount: 0 }), match("m2", { unreadCount: 3 })];
    expect(clearUnread(list, "m1")).toBe(list); // already read
    expect(clearUnread(list, "nope")).toBe(list); // unknown chat
    expect(clearUnread([], "m1")).toEqual([]);
    const cleared = clearUnread(list, "m2");
    expect(cleared).not.toBe(list);
    expect(cleared[1]!.unreadCount).toBe(0);
    expect(cleared[0]).toBe(list[0]); // untouched entries keep their identity
  });

  it("clears unread and totals the badge", () => {
    const list = [match("m1", { unreadCount: 2 }), match("m2", { unreadCount: 3 })];
    expect(totalUnread(list)).toBe(5);
    expect(totalUnread(clearUnread(list, "m1"))).toBe(3);
  });
});

describe("formatChatTime", () => {
  const now = new Date(2026, 11, 8, 15, 30); // Tue 8 Dec 2026, local time
  it("shows HH:MM today, weekday this week, D/M otherwise", () => {
    expect(formatChatTime(new Date(2026, 11, 8, 9, 5).toISOString(), now)).toBe("09:05");
    expect(formatChatTime(new Date(2026, 11, 6, 23, 59).toISOString(), now)).toBe("Sun");
    expect(formatChatTime(new Date(2026, 11, 1, 10, 0).toISOString(), now)).toBe("1/12");
    expect(formatChatTime(new Date(2026, 10, 20, 10, 0).toISOString(), now)).toBe("20/11");
  });
});

describe("formatMessageTime", () => {
  it("is 12-hour with AM/PM and no leading zero on the hour", () => {
    expect(formatMessageTime(new Date(2026, 11, 8, 20, 41).toISOString())).toBe("8:41 PM");
    expect(formatMessageTime(new Date(2026, 11, 8, 0, 5).toISOString())).toBe("12:05 AM");
    expect(formatMessageTime(new Date(2026, 11, 8, 12, 0).toISOString())).toBe("12:00 PM");
    expect(formatMessageTime(new Date(2026, 11, 8, 9, 7).toISOString())).toBe("9:07 AM");
  });
});

describe("chat route params", () => {
  const OID = "6b16e1d2b57211d15f380754";
  const card = {
    userId: "u1",
    displayName: "Bea",
    photos: ["https://x/1.jpg", "https://x/2.jpg"],
  } as unknown as DeckCard;
  const summary = {
    id: OID,
    createdAt: "2026-12-01T00:00:00.000Z",
    unreadCount: 0,
    user: { userId: "u1", displayName: "Bea", photo: "https://x/1.jpg" },
  } as MatchSummaryDto;

  it("the match modal and the chat list build IDENTICAL params for the same match", () => {
    expect(chatTargetFromPartner(OID, partnerFromCard(card))).toEqual(chatTargetFromMatch(summary));
    expect(chatTargetFromMatch(summary)).toEqual({
      matchId: OID,
      name: "Bea",
      otherUserId: "u1",
      photo: "https://x/1.jpg",
    });
  });
  it("omits photo when there is none instead of passing undefined", () => {
    const bare = { ...card, photos: [] } as unknown as DeckCard;
    expect("photo" in chatTargetFromPartner(OID, partnerFromCard(bare))).toBe(false);
  });
  it("toMatchId accepts a string or any of the id shapes an API might nest it in", () => {
    expect(toMatchId(OID)).toBe(OID);
    expect(toMatchId({ matchId: OID })).toBe(OID);
    expect(toMatchId({ id: OID })).toBe(OID);
    expect(toMatchId({ _id: OID })).toBe(OID);
    expect(toMatchId({ _id: { $oid: OID } })).toBe(OID);
    expect(toMatchId({ match: { _id: OID } })).toBeNull(); // not a shape we know: do not guess
  });
  it("toMatchId rejects everything that is not a 24-hex id", () => {
    for (const bad of [
      undefined,
      null,
      5,
      "",
      "abc",
      OID + "0",
      "../x",
      {},
      { _id: {} },
      { _id: { _id: { _id: { _id: OID } } } },
    ])
      expect(toMatchId(bad), JSON.stringify(bad)).toBeNull();
  });
});

describe("removeMatch", () => {
  const m = (id: string) => ({
    id,
    createdAt: "2026-12-01T00:00:00.000Z",
    mode: "friends" as const,
    label: "Friend",
    unreadCount: 0,
    user: { userId: `u${id}`, displayName: id },
  });
  it("drops only that match", () => {
    expect(removeMatch([m("a"), m("b")], "a").map((x) => x.id)).toEqual(["b"]);
  });
  it("returns the same array when the match is not listed, so the store does not re-render", () => {
    const list = [m("a")];
    expect(removeMatch(list, "zzz")).toBe(list);
  });
});

const OID = "6b16e1d2b57211d15f380754";

describe("match mode in chat targets", () => {
  const summary: MatchSummaryDto = {
    id: OID,
    createdAt: "2026-12-01T00:00:00.000Z",
    mode: "dating",
    label: "Dating",
    unreadCount: 0,
    user: { userId: "6b16e1d2b57211d15f380770", displayName: "Bea" },
  };
  it("the chat list forwards the match's mode", () => {
    expect(chatTargetFromMatch(summary).matchMode).toBe("dating");
    expect(chatTargetFromMatch({ ...summary, mode: "friends" }).matchMode).toBe("friends");
  });
  it("the match modal forwards the mode it showed, and leaves it out when unknown", () => {
    const partner = { userId: summary.user.userId, displayName: "Bea" };
    expect(chatTargetFromPartner(OID, partner, "friends").matchMode).toBe("friends");
    expect(chatTargetFromPartner(OID, partner, "dating")).toMatchObject({
      matchId: OID,
      name: "Bea",
      matchMode: "dating",
    });
    expect("matchMode" in chatTargetFromPartner(OID, partner)).toBe(false);
  });
});
