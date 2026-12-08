import { describe, expect, it } from "vitest";
import {
  systemMessageText,
  upgradeMessageText,
  type MatchSummaryDto,
  type MessageDto,
} from "@hackrift/shared";
import { applyNewMessage, applyUpgrade, readIndicatorId, upgradeNoticeText } from "./chatLogic";

const match = (id: string, mode: "friends" | "dating", label: string): MatchSummaryDto => ({
  id,
  createdAt: "2026-12-01T00:00:00.000Z",
  mode,
  label,
  unreadCount: 0,
  user: { userId: `u-${id}`, displayName: "Bea" },
});

const system = (over: Partial<MessageDto> = {}): MessageDto => ({
  id: "s1",
  matchId: "m1",
  senderId: "other",
  receiverId: "me",
  text: upgradeMessageText("dating"),
  createdAt: "2026-12-08T10:00:00.000Z",
  readAt: "2026-12-08T10:00:00.000Z",
  type: "system",
  ...over,
});

describe("applyUpgrade", () => {
  it("moves the chat to the new mode and label, keeping the rest of the list", () => {
    const list = [match("m1", "friends", "Study Buddy"), match("m2", "dating", "Dating")];
    const next = applyUpgrade(list, { matchId: "m1", mode: "dating", label: "Dating" });
    expect(next.map((m) => [m.id, m.mode, m.label])).toEqual([
      ["m1", "dating", "Dating"],
      ["m2", "dating", "Dating"],
    ]);
    expect(next[1]).toBe(list[1]);
  });
  it("is the same array for an unknown chat or no change (no re-render)", () => {
    const list = [match("m1", "dating", "Dating")];
    expect(applyUpgrade(list, { matchId: "zzz", mode: "friends", label: "Friend" })).toBe(list);
    expect(applyUpgrade(list, { matchId: "m1", mode: "dating", label: "Dating" })).toBe(list);
  });
  it("words the toast for each mode", () => {
    expect(upgradeNoticeText("Bea", "dating")).toBe("You and Bea are now in Dating Mode!");
    expect(upgradeNoticeText("Bea", "friends")).toBe("You and Bea are now in Friends Mode!");
  });
});

describe("system messages", () => {
  it("fill in the reader's partner name", () => {
    expect(systemMessageText(upgradeMessageText("dating"), "Bea")).toBe(
      "You and Bea are now in Dating Mode! You can change this back in the chat settings.",
    );
    expect(systemMessageText(upgradeMessageText("friends"), "Bea")).toContain("Friends Mode");
  });
  it("never count as unread, but move the chat to the top with a readable preview", () => {
    const list = [match("m0", "friends", "Friend"), match("m1", "dating", "Dating")];
    const next = applyNewMessage(list, system(), "me", null)!;
    expect(next[0]!.id).toBe("m1");
    expect(next[0]!.unreadCount).toBe(0);
    expect(next[0]!.lastMessagePreview).toMatch(/^You and Bea are now in Dating Mode/);
  });
  it("a normal message still counts", () => {
    const list = [match("m1", "dating", "Dating")];
    const text = system({ type: undefined, text: "hello", readAt: null });
    expect(applyNewMessage(list, text, "me", null)![0]!.unreadCount).toBe(1);
  });
  it("the Read label ignores my system notice", () => {
    const mineSystem = system({ senderId: "me", receiverId: "other", id: "s2" });
    const mineText = system({
      id: "t1",
      type: undefined,
      senderId: "me",
      receiverId: "other",
      text: "hi",
      createdAt: "2026-12-08T09:00:00.000Z",
    });
    expect(readIndicatorId([mineSystem, mineText], "me")).toBe("t1");
  });
});
